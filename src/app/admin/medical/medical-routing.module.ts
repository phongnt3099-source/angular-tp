import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { ExaminationListComponent } from './examination-components/examination-list.component';
import { ExaminationEditComponent } from './examination-components/examination-edit.component';
import { ElectronicMedicalRecordListComponent } from './electronic-medical-records/electronic-medical-record-list.component';
import { ElectronicMedicalRecordDetailComponent } from './electronic-medical-records/electronic-medical-record-detail.component';
import { ElectronicMedicalRecordEditComponent } from './electronic-medical-records/electronic-medical-record-edit.component';

const routes: Routes = [
    // 1. Khám & Điều trị (Examination)
    {
        path: 'examination',
        component: ExaminationListComponent,
        data: { permission: 'Pages.Medical.Examination' },
        pathMatch: 'full',
    },
    // 2. Tạo mới phiếu khám (từ trang danh sách): /app/admin/medical/examination/examination-create
    {
        path: 'examination/examination-create',
        component: ExaminationEditComponent,
        data: { permission: 'Pages.Medical.Examination.Create' },
        pathMatch: 'full',
    },
    // 3. Tạo mới phiếu khám cho khách hàng cụ thể (từ CustomerDetail): /app/admin/medical/examination/examination-create/:id
    {
        path: 'examination/examination-create/:id',
        component: ExaminationEditComponent,
        data: { permission: 'Pages.Medical.Examination.Create' },
        pathMatch: 'full',
    },
    // 4. Chỉnh sửa phiếu khám: /app/admin/medical/examination/examination-edit/:id
    {
        path: 'examination/examination-edit/:id',
        component: ExaminationEditComponent,
        data: { permission: 'Pages.Medical.Examination.Update' },
        pathMatch: 'full',
    },

    // 2. Hồ sơ bệnh án điện tử (Electronic Medical Record)
    {
        path: 'electronic-medical-record',
        component: ElectronicMedicalRecordListComponent,
        pathMatch: 'full',
    },
    {
        path: 'electronic-medical-record-edit/:id',
        component: ElectronicMedicalRecordEditComponent,
        pathMatch: 'full',
        //    data: { permission: 'Pages.Medical.EMR' } 
    }
];

@NgModule({
    imports: [RouterModule.forChild(routes)],
    exports: [RouterModule],
})
export class MedicalRoutingModule { }
