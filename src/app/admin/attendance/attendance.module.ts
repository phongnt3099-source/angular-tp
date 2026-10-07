import { NgModule } from '@angular/core';
import { AdminSharedModule } from '@app/admin/shared/admin-shared.module';
import { AppSharedModule } from '@app/shared/app-shared.module';
import { SharedDropdownComponent } from '@app/components/shared-dropdown/shared-dropdown.component';
import { ClinicNetworkServiceProxy, EmployeeServiceProxy, EmployeeShiftServiceProxy, HolidayServiceProxy, ShiftServiceProxy } from '@shared/service-proxies/service-proxies';
import { CommonModule } from '@angular/common';
import { HeaderComponent } from '@shared/components/header/header.component';
import { DatePickerComponent } from '@app/components/date-picker/date-picker.component';
import { AttendanceRoutingModule } from './attendance-routing.module';
import { AttendanceConfigComponent } from './components/attendance-config/attendance-config.component';
import { ReactiveFormsModule } from '@angular/forms';
import { AttendanceCalendarComponent } from './components/attendance-calendar/attendance-calendar.component';
import { ShiftAssignmentComponent } from './components/shift-assignment/shift-assignment.component';
import { BatchEmployeeModalComponent } from './components/shift-assignment/modal/batch-employee-modal.component';


@NgModule({
    declarations: [
        AttendanceConfigComponent,
        AttendanceCalendarComponent,
        ShiftAssignmentComponent,
        BatchEmployeeModalComponent
    ],
    imports: [
        CommonModule,
        ReactiveFormsModule,
        AppSharedModule,
        AdminSharedModule,
        AttendanceRoutingModule,
        SharedDropdownComponent,
        CommonModule,
        HeaderComponent,
        DatePickerComponent,
    ],
    providers: [
        ClinicNetworkServiceProxy,
        HolidayServiceProxy,
        ShiftServiceProxy,
        EmployeeShiftServiceProxy,
        EmployeeServiceProxy
    ]
})
export class AttendanceModule {}
