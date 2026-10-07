import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ModalModule } from 'ngx-bootstrap/modal';
import { AppSharedModule } from '@app/shared/app-shared.module';
// Services
import { CameraStreamService } from './services/camera-stream.service';
// Components
import { FaceAttendanceModalComponent } from './face-attendance-modal/face-attendance-modal.component';



@NgModule({
    declarations: [
        FaceAttendanceModalComponent,
    ],
    imports: [
        CommonModule,
        FormsModule,
        ModalModule.forRoot(),
        AppSharedModule
    ],
    providers: [
        CameraStreamService
    ],
    exports: [
        FaceAttendanceModalComponent
    ]
})
export class BiometricsModule { }