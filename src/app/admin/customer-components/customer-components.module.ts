import { NgModule } from '@angular/core';
import { AdminSharedModule } from '@app/admin/shared/admin-shared.module';
import { AppSharedModule } from '@app/shared/app-shared.module';
import { CustomerComponentsRoutingModule } from './customer-components-routing.module';
import { CreateCustomerModalComponent } from './create-customer-modal.component';
import { SharedDropdownComponent } from '@app/components/shared-dropdown/shared-dropdown.component';
import { CustomerNoteServiceProxy, CustomerServiceProxy, ExaminationServiceProxy, RelationshipServiceProxy } from '@shared/service-proxies/service-proxies';
import { CustomerComponentsComponent } from './customer-list.component';
import { CommonModule } from '@angular/common';
import { CustomerDetailComponent } from './customer-detail.component';
import { SelectCustomerModalComponent } from './select-customer-modal.component';
import { AppointmentComponentsModule } from '../appointment-components/appointment-components.module';
import { HeaderComponent } from '@shared/components/header/header.component';
import { DatePickerComponent } from '@app/components/date-picker/date-picker.component';
import { MedicalModule } from '../medical/medical.module';


@NgModule({
    declarations: [
        CustomerComponentsComponent,
        CustomerDetailComponent,
    ],
    exports: [
        SelectCustomerModalComponent,
        CreateCustomerModalComponent,
    ],
    imports: [AppSharedModule, AdminSharedModule, CustomerComponentsRoutingModule, SharedDropdownComponent, CommonModule, AppointmentComponentsModule, HeaderComponent, DatePickerComponent, MedicalModule, SelectCustomerModalComponent, CreateCustomerModalComponent],
    providers: [
        CustomerServiceProxy,
        ExaminationServiceProxy,
        RelationshipServiceProxy,
        CustomerNoteServiceProxy
    ]
})
export class CustomerComponentsModule { }
