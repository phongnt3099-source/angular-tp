import { NgModule } from '@angular/core';
import { AdminSharedModule } from '@app/admin/shared/admin-shared.module';
import { AppSharedModule } from '@app/shared/app-shared.module';
import { SharedDropdownComponent } from '@app/components/shared-dropdown/shared-dropdown.component';
import { AttachmentServiceProxy, CustomerServiceProxy, EmployeeServiceProxy, EMRServiceProxy, ExaminationServiceProxy, InvoiceServiceProxy, MedConsentServiceProxy, RelationshipServiceProxy, ServiceServiceProxy, ServiceTypeServiceProxy, TransactionServiceProxy } from '@shared/service-proxies/service-proxies';
import { CommonModule, CurrencyPipe } from '@angular/common';
import { HeaderComponent } from '@shared/components/header/header.component';
import { MedicalRoutingModule } from './medical-routing.module';
import { DatePickerComponent } from '@app/components/date-picker/date-picker.component';
import { CalendarModule } from 'primeng/calendar';
import { QRCodeComponent } from 'angularx-qrcode';
import { ExaminationEditComponent } from './examination-components/examination-edit.component';
import { ProcedureConsentModalComponent } from './examination-components/procedure-consent-modal/procedure-consent-modal.component';
import { TreatmentPlanComponent } from './examination-components/treatment-plan/treatment-plan.component';
import { ExaminationListComponent } from './examination-components/examination-list.component';
import { TransactionComponentsModule } from '../transaction-components/transaction-components.module';
import { AppointmentComponentsModule } from '../appointment-components/appointment-components.module';
import { MedicalAttachmentComponent } from './medical-attachment/medical-attachment.component';
import { ElectronicMedicalRecordListComponent } from './electronic-medical-records/electronic-medical-record-list.component';
import { ElectronicMedicalRecordDetailComponent } from './electronic-medical-records/electronic-medical-record-detail.component';
import { MenuModule } from 'primeng/menu';
import { SidebarModule } from 'primeng/sidebar';
import { TabViewModule } from 'primeng/tabview';
import { CheckboxModule } from 'primeng/checkbox';
import { DocumentPreviewModalComponent } from './medical-attachment/document-preview-modal.component';
import { SelectCustomerModalComponent } from '../customer-components/select-customer-modal.component';
import { CreateCustomerModalComponent } from '../customer-components/create-customer-modal.component';
import { ReturnRecordToExamModalComponent } from './electronic-medical-records/return-record-to-exam-modal.component';
import { BkavInvoiceConfigModalComponent } from './electronic-medical-records/bkav-invoice-config-modal.component';
import { ElectronicMedicalRecordEditComponent } from './electronic-medical-records/electronic-medical-record-edit.component';

@NgModule({
    declarations: [
        ExaminationEditComponent,
        ExaminationListComponent,
        ProcedureConsentModalComponent,
        TreatmentPlanComponent,
        MedicalAttachmentComponent,
        ElectronicMedicalRecordListComponent,
        ElectronicMedicalRecordDetailComponent,
        DocumentPreviewModalComponent,
        ReturnRecordToExamModalComponent,
        BkavInvoiceConfigModalComponent,
        ElectronicMedicalRecordEditComponent
    ],
    imports: [
        CommonModule,
        AppSharedModule,
        AdminSharedModule,
        MedicalRoutingModule,
        TransactionComponentsModule,
        AppointmentComponentsModule,

        // Standalone Components
        SharedDropdownComponent,
        HeaderComponent,
        DatePickerComponent,
        QRCodeComponent,
        SelectCustomerModalComponent,
        CreateCustomerModalComponent,

        // PrimeNG Modules
        CalendarModule,
        SidebarModule,
        TabViewModule,
        CheckboxModule,
        MenuModule,

    ],
    exports: [
        MedicalAttachmentComponent,
    ],
    providers: [
        AttachmentServiceProxy,
        CustomerServiceProxy,
        RelationshipServiceProxy,
        ExaminationServiceProxy,
        ServiceServiceProxy,
        ServiceTypeServiceProxy,
        EmployeeServiceProxy,
        MedConsentServiceProxy,
        TransactionServiceProxy,
        EMRServiceProxy,
        InvoiceServiceProxy,
        CurrencyPipe
    ]
})
export class MedicalModule { }
