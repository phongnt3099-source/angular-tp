import { Component, Injector, OnInit, ViewChild } from '@angular/core';
import { appModuleAnimation } from '@shared/animations/routerTransition';
import { AppComponentBase } from '@shared/common/app-component-base';
import { CreateCustomerModalComponent } from './create-customer-modal.component';
import { CM_CUSTOMER_ENTITY, CM_CUSTOMER_NOTE_ENTITY, CustomerNoteServiceProxy, CustomerServiceProxy, ExaminationServiceProxy, RelationshipServiceProxy, ExaminationTimelineDto, MED_EXAMINATION_ENTITY } from '@shared/service-proxies/service-proxies';
import { LazyLoadEvent } from 'primeng/api';
import { Paginator } from 'primeng/paginator';
import { finalize } from 'rxjs/operators';
import { ActivatedRoute, Router } from '@angular/router';
import { CreateAppointmentModalComponent } from '../appointment-components/create-appointment-modal.component';
import { MedicalAttachmentComponent } from '../medical/medical-attachment/medical-attachment.component';

@Component({
    templateUrl: './customer-detail.component.html',
    styleUrls: ['./customer-detail.component.css'],
    animations: [appModuleAnimation()],
})
export class CustomerDetailComponent extends AppComponentBase implements OnInit {

    @ViewChild('createCustomerModal', { static: true }) createCustomerModal!: CreateCustomerModalComponent;
    @ViewChild('createAppointmentModal', { static: true }) createAppointmentModal!: CreateAppointmentModalComponent;
    @ViewChild('paginator', { static: true }) paginator!: Paginator;
    @ViewChild('attachmentComp') attachmentComp?: MedicalAttachmentComponent;
    alertVisible = true;
    treatmentList: MED_EXAMINATION_ENTITY[] = [];
    timelineModel: ExaminationTimelineDto[] = [];

    inputModel: CM_CUSTOMER_ENTITY = new CM_CUSTOMER_ENTITY();
    noteList: CM_CUSTOMER_NOTE_ENTITY[] = [];
    newNoteContent = '';

    activeRightTab: 'TIMELINE' | 'NOTES' | 'ATTACHMENTS' = 'TIMELINE';
    showAllTimeline = false;
    constructor(
        injector: Injector,
        private _customerService: CustomerServiceProxy,
        private activeRoute: ActivatedRoute,
        private _router: Router,
        private _customerNoteService: CustomerNoteServiceProxy,
        private _examinationService: ExaminationServiceProxy,
        private _relationshipService: RelationshipServiceProxy,
    ) {
        super(injector);
        this.inputModel.cuS_ID = this.getRouteParam('customerId');
    }
    ngOnInit(): void {
        this.getCustomer();
        this.getExaminations();
        this.loadCustomerNotes();
    }

    get attachmentCount(): number {
        return this.attachmentComp?.savedFiles?.length ?? 0;
    }

    get currentUserFullName(): string {
        const user = this.appSession?.user;
        if (!user) {
            return '';
        }
        const fullName = [user.surname, user.name].filter(Boolean).join(' ').trim();
        return fullName || user.userName || '';
    }
    deleteCustomer(): void {
        this.message.confirm(
            'Bạn có chắc chắn muốn xóa khách hàng này không?',
            'Xác nhận xóa',
            (isConfirmed) => {
                if (isConfirmed) {
                    this._customerService.cM_CUSTOMER_Del(this.inputModel.cuS_ID).subscribe(() => {
                        this.notify.success(this.l('Xóa khách hàng thành công'));
                        this.goBack();
                    });
                }
            }
        );

    }
    getDisplayName(fullName: string): string {
        if (!fullName) return '';

        // Cắt chuỗi theo khoảng trắng và lấy phần tử cuối cùng
        const words = fullName.trim().split(' ');
        const firstName = words[words.length - 1];

        return firstName;
    }
    printProfile(): void {
        // Logic to print customer profile
    }
    goBack(): void {
        this._router.navigate(['/app/admin', 'customer-list']);
    }
    getRouteParam(key: string): any {
        return (this.activeRoute.params as any).value[key];
    }
    openZalo(phone: string): void {
        if (!phone) {
            // Thông báo nếu không có SĐT
            this.notify.warn('Không có số điện thoại để mở Zalo');
            return;
        }

        // 1. Loại bỏ tất cả ký tự không phải là số (khoảng trắng, dấu chấm, gạch ngang)
        const cleanPhone = phone.replace(/\D/g, '');

        // 2. Cấu trúc URL chuẩn của Zalo
        const zaloUrl = `https://zalo.me/${cleanPhone}`;

        // 3. Mở ở tab mới
        window.open(zaloUrl, '_blank');
    }

    getCustomer(): void {
        this._customerService
            .cM_CUSTOMER_GetById(this.inputModel.cuS_ID)
            .pipe(finalize(() => (this.alertVisible = true)))
            .subscribe((result) => {
                this.inputModel = result;
                this.loadCustomerRelationships();
            });
    }
    loadCustomerRelationships(): void {
        if (!this.inputModel?.cuS_ID) return;
        this._relationshipService.cM_RELATIONSHIP_ById(this.inputModel.cuS_ID).subscribe({
            next: (res: any) => {
                const list = Array.isArray(res) ? res : (res?.resultList || []);
                (this.inputModel as any).relationList = list;
            }
        });
    }
    addNewNote(): void {
        if (!this.inputModel.notes) {
            this.inputModel.notes = '';
        }
        this.inputModel.notes += '\n' + 'Ghi chú mới: ' + new Date().toLocaleString();
        // this._customerService
        //     .cM_CUSTOMER_Update(this.inputModel)
        //     .pipe(finalize(() => (this.alertVisible = true)))
        //     .subscribe(() => {
        //         this.notify.success(this.l('Ghi chú đã được thêm thành công'));
        //     });
    }
    addTreatment(): void {
        if (!this.isGranted('Pages.Medical.Examination.Create')) {
            return;
        }
        this._router.navigate(['/app/admin/medical/examination/examination-create', this.inputModel.cuS_ID]);
    }
    addAppointment(Id?: string): void {
        if (!this.isGranted('Pages.Medical.Appointment.Create') && !this.isGranted('Pages.Medical.Appointment')) {
            return;
        }
        this.createAppointmentModal.show(this.inputModel.cuS_ID, Id)
    }
    viewExaminationDetail(exmId: string | undefined): void {
        if (!exmId) return;

        if (!this.isGranted('Pages.Medical.Examination.Update')) {
            return;
        }

        const url = `${window.location.origin}/app/admin/medical/examination/examination-edit/${exmId}`;
        window.open(url, '_blank');
    }
    editCustomer(): void {
        this.createCustomerModal.show(this.inputModel.cuS_ID);
    }
    hideAlert(): void {
        this.alertVisible = false;
    }
    getStatusClass(status: any): string {
        switch (status) {
            case 1: return 'text-primary';      // Đang điều trị
            case 2: return 'text-success';   // Đã xong
            case 3: return 'text-warning';     // Chờ xử lý
            default: return 'text-secondary';
        }
    }
    scrollToAttachments(): void {
        this.activeRightTab = 'ATTACHMENTS';
        setTimeout(() => {
            const el = document.getElementById('customer-workspace-tabs');
            if (el) {
                el.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }
        }, 50);
    }
    getExaminations(): void {
        if (!this.isGranted('Pages.Medical.Examination')) {
            return;
        }
        const searchParam = new MED_EXAMINATION_ENTITY();
        searchParam.skipCount = 0;
        searchParam.maxResultCount = 4;
        searchParam.exM_PATIENT_ID = this.inputModel.cuS_ID;

        this._examinationService
            .mED_EXAMINATION_Search(
                searchParam)
            .pipe(finalize(() => {
            }))
            .subscribe((result) => {
                this.treatmentList = result.items ?? []
            });
        this._examinationService
            .mED_EXAMINATION_Timeline(
                this.inputModel.cuS_ID)
            .pipe(finalize(() => {
            }))
            .subscribe((result) => {
                this.timelineModel = result ?? []
            });
    }
    /**
   * 1. LẤY DANH SÁCH GHI CHÚ (Gọi Proc CM_CUSTOMER_NOTES_Search)
   */
    loadCustomerNotes(): void {
        this._customerNoteService.cM_CUSTOMER_NOTE_Get(this.inputModel.cuS_ID).subscribe({
            next: (res: any) => {
                // Đảm bảo dữ liệu map chuẩn mảng object
                this.noteList = res || [];
            },
            error: (err) => {
                this.notify.error('Không thể tải danh sách ghi chú lịch sử.', 'Lỗi Hệ Thống');
            }
        });
    }

    /**
     * 2. THÊM MỚI GHI CHÚ (Gọi Proc CM_CUSTOMER_NOTES_Ins)
     */
    saveNewNote(): void {
        // Validation nhanh phía client
        if (!this.newNoteContent || !this.newNoteContent.trim()) {
            this.notify.warn('Vui lòng nhập nội dung ghi chú/chỉ định.', 'Cảnh Báo');
            return;
        }

        let payload: CM_CUSTOMER_NOTE_ENTITY = new CM_CUSTOMER_NOTE_ENTITY();
        payload.cuS_ID = this.inputModel.cuS_ID;
        payload.notE_CONTENT = this.newNoteContent.trim();
        payload.makeR_ID = this.appSession.user.userName;
        payload.updatE_ID = this.appSession.user.userName;

        this._customerNoteService.cM_CUSTOMER_NOTE_Ins(payload).subscribe({
            next: (res: any) => {
                if (res && res.result === '0') {
                    this.notify.success('Lưu ghi chú điều trị thành công!', 'Thành Công');

                    // Clear trắng ô textarea nhập liệu
                    this.newNoteContent = '';

                    // Tải lại danh sách lịch sử để cập nhật tức thì lên UI
                    this.loadCustomerNotes();
                } else {
                    this.notify.error(res.errorDesc || 'Không thể lưu ghi chú.', 'Thông Báo');
                }
            },
            error: (err) => {
                this.notify.error('Lỗi kết nối máy chủ khi lưu ghi chú.', 'Lỗi Hệ Thống');
            }
        });
    }

    /**
     * 3. XÓA GHI CHÚ LOGIC (Sau khi nhấn nút Thùng rác nhỏ - Gọi Proc CM_CUSTOMER_NOTES_Del)
     */
    deleteNote(noteId: number): void {
        if (!noteId) return;

        if (confirm('Bạn có chắc chắn muốn xóa bản ghi chú/chỉ định này không?')) {
            this._customerNoteService.cM_CUSTOMER_NOTE_Del(noteId.toString(), this.appSession.user.userName).subscribe({
                next: (res: any) => {
                    if (res && res.result === '0') {
                        this.notify.success('Đã xóa ghi chú thành công.', 'Thành Công');

                        // Xóa trực tiếp phần tử trên mảng UI (hoặc load lại hàm loadCustomerNotes)
                        this.noteList = this.noteList.filter(item => item.notE_ID !== noteId);
                    } else {
                        this.notify.error(res.errorDesc || 'Không thể xóa bản ghi.', 'Thông Báo');
                    }
                },
                error: (err) => {
                    this.notify.error('Gặp lỗi khi thực hiện lệnh xóa.', 'Lỗi Hệ Thống');
                }
            });
        }
    }
    navigateToCustomer(Id: string): void {
        if (!Id) return;

        // Điều hướng chính xác theo hệ thống định tuyến của Admin
        const url = `/app/admin/customer-detail/${Id}`;
        window.open(url, '_blank');
    }
}
