import { IAjaxResponse, TokenService } from 'abp-ng2-module';
import { Component, ElementRef, EventEmitter, Injector, OnDestroy, Output, ViewChild } from '@angular/core';
import { AppConsts } from '@shared/AppConsts';
import { AppComponentBase } from '@shared/common/app-component-base';
import { ProfileServiceProxy, UpdateProfilePictureInput } from '@shared/service-proxies/service-proxies';
import { FileUploader, FileUploaderOptions, FileItem } from 'ng2-file-upload';
import { ModalDirective } from 'ngx-bootstrap/modal';
import { finalize } from 'rxjs/operators';
import { ImageCroppedEvent } from 'ngx-image-cropper';

@Component({
    selector: 'changeProfilePictureModal',
    templateUrl: './change-profile-picture-modal.component.html',
    styleUrls: ['./change-profile-picture-modal.component.scss'],
})
export class ChangeProfilePictureModalComponent extends AppComponentBase implements OnDestroy {
    @ViewChild('changeProfilePictureModal', { static: true }) modal: ModalDirective;
    @ViewChild('fileInput') fileInputRef?: ElementRef<HTMLInputElement>;

    @Output() modalSave: EventEmitter<number> = new EventEmitter<number>();

    public active = false;
    public uploader: FileUploader;
    public temporaryPictureUrl: string;
    public saving = false;
    public maxProfilPictureBytesUserFriendlyValue = 5;
    public useGravatarProfilePicture = false;

    imageChangedEvent: any = '';
    selectedFileName = '';
    selectedFileSizeText = '';
    croppedPreviewUrl = '';
    isDragOver = false;
    userId: number = null;

    private _uploaderOptions: FileUploaderOptions;

    constructor(injector: Injector, private _profileService: ProfileServiceProxy, private _tokenService: TokenService) {
        super(injector);
    }

    initializeModal(): void {
        this.active = true;
        this.temporaryPictureUrl = '';
        this.imageChangedEvent = '';
        this.selectedFileName = '';
        this.selectedFileSizeText = '';
        this.isDragOver = false;
        this.revokePreviewUrl();
        this.useGravatarProfilePicture = this.setting.getBoolean('App.UserManagement.UseGravatarProfilePicture');
        if (!this.canUseGravatar()) {
            this.useGravatarProfilePicture = false;
        }
        this.initFileUploader();
    }

    show(userId?: number): void {
        this.initializeModal();
        this.modal.show();
        this.userId = userId;
    }

    close(): void {
        this.active = false;
        this.imageChangedEvent = '';
        this.selectedFileName = '';
        this.selectedFileSizeText = '';
        this.isDragOver = false;
        this.revokePreviewUrl();
        this.uploader?.clearQueue();
        this.modal.hide();
    }

    triggerFilePicker(): void {
        if (this.useGravatarProfilePicture) {
            return;
        }
        this.fileInputRef?.nativeElement?.click();
    }

    onDragOver(event: DragEvent): void {
        if (this.useGravatarProfilePicture) {
            return;
        }
        event.preventDefault();
        event.stopPropagation();
        this.isDragOver = true;
    }

    onDragLeave(event: DragEvent): void {
        event.preventDefault();
        event.stopPropagation();
        this.isDragOver = false;
    }

    onDrop(event: DragEvent): void {
        if (this.useGravatarProfilePicture) {
            return;
        }
        event.preventDefault();
        event.stopPropagation();
        this.isDragOver = false;

        const files = event.dataTransfer?.files;
        if (files && files.length > 0) {
            this.processSelectedFile(files[0], { target: { files } });
        }
    }

    fileChangeEvent(event: any): void {
        const file: File | undefined = event?.target?.files?.[0];
        if (!file) {
            return;
        }
        this.processSelectedFile(file, event);
    }

    private processSelectedFile(file: File, cropperEvent: any): void {
        if (!file.type.startsWith('image/')) {
            this.message.warn('Vui lòng chọn tệp hình ảnh (JPG, PNG, WEBP).');
            return;
        }
        if (file.size > 5242880) {
            this.message.warn(this.l('ProfilePicture_Warn_SizeLimit', this.maxProfilPictureBytesUserFriendlyValue));
            return;
        }

        this.selectedFileName = file.name;
        this.selectedFileSizeText = this.formatFileSize(file.size);
        this.imageChangedEvent = cropperEvent;
    }

    private formatFileSize(bytes: number): string {
        if (bytes < 1024) return `${bytes} B`;
        if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
        return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
    }

    imageCroppedFile(event: ImageCroppedEvent): void {
        if (!event.blob) {
            return;
        }

        this.revokePreviewUrl();
        this.croppedPreviewUrl = URL.createObjectURL(event.blob);

        this.uploader.clearQueue();
        this.uploader.addToQueue([<File>event.blob]);
    }

    private revokePreviewUrl(): void {
        if (this.croppedPreviewUrl) {
            URL.revokeObjectURL(this.croppedPreviewUrl);
            this.croppedPreviewUrl = '';
        }
    }

    initFileUploader(): void {
        this._uploaderOptions = { url: AppConsts.remoteServiceBaseUrl + '/Profile/UploadProfilePicture' };
        this._uploaderOptions.autoUpload = false;
        this._uploaderOptions.authToken = 'Bearer ' + this._tokenService.getToken();
        this._uploaderOptions.removeAfterUpload = true;
        this.uploader = new FileUploader(this._uploaderOptions);

        this.uploader.onAfterAddingFile = (file) => {
            file.withCredentials = false;
        };

        let token = this.guid();
        this.uploader.onBuildItemForm = (fileItem: FileItem, form: any) => {
            form.append('FileType', fileItem.file.type);
            form.append('FileName', 'ProfilePicture');
            form.append('FileToken', token);
        };

        this.uploader.onSuccessItem = (item, response, status) => {
            const resp = <IAjaxResponse>JSON.parse(response);
            if (resp.success) {
                this.updateProfilePicture(token);
            } else {
                this.message.error(resp.error.message);
            }
        };
    }

    updateProfilePicture(fileToken: string): void {
        const input = new UpdateProfilePictureInput();
        input.fileToken = fileToken;

        if (this.userId) {
            input.userId = this.userId;
        }

        this.saving = true;
        this._profileService
            .updateProfilePicture(input)
            .pipe(
                finalize(() => {
                    this.saving = false;
                })
            )
            .subscribe(() => {
                abp.setting.values['App.UserManagement.UseGravatarProfilePicture'] =
                    this.useGravatarProfilePicture.toString();
                abp.event.trigger('profilePictureChanged');
                this.modalSave.emit(this.userId);
                this.close();
            });
    }

    updateProfilePictureToUseGravatar(): void {
        const input = new UpdateProfilePictureInput();
        input.useGravatarProfilePicture = this.useGravatarProfilePicture;

        this.saving = true;
        this._profileService
            .updateProfilePicture(input)
            .pipe(
                finalize(() => {
                    this.saving = false;
                })
            )
            .subscribe(() => {
                abp.setting.values['App.UserManagement.UseGravatarProfilePicture'] =
                    this.useGravatarProfilePicture.toString();
                abp.event.trigger('profilePictureChanged');
                this.close();
            });
    }

    guid(): string {
        function s4() {
            return Math.floor((1 + Math.random()) * 0x10000)
                .toString(16)
                .substring(1);
        }

        return s4() + s4() + '-' + s4() + '-' + s4() + '-' + s4() + '-' + s4() + s4() + s4();
    }

    get canSubmit(): boolean {
        if (this.saving) {
            return false;
        }
        if (this.useGravatarProfilePicture) {
            return true;
        }
        return !!(this.imageChangedEvent && this.uploader?.queue?.length > 0);
    }

    save(): void {
        if (this.useGravatarProfilePicture) {
            this.updateProfilePictureToUseGravatar();
        } else {
            this.uploader.uploadAll();
        }
    }

    canUseGravatar(): boolean {
        return this.setting.getBoolean('App.UserManagement.AllowUsingGravatarProfilePicture');
    }

    ngOnDestroy(): void {
        this.revokePreviewUrl();
    }
}
