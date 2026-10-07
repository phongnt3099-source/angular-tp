import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { AttendanceConfigComponent } from './components/attendance-config/attendance-config.component';
import { AttendanceCalendarComponent } from './components/attendance-calendar/attendance-calendar.component';
import { ShiftAssignmentComponent } from './components/shift-assignment/shift-assignment.component';

const routes: Routes = [
    {
        path: 'attendance-calendar',
        component: AttendanceCalendarComponent,
        pathMatch: 'full',
    },
    {
        path: 'attendance-config',
        component: AttendanceConfigComponent,
        pathMatch: 'full',
    },
    {
        path: 'shift-assignment',
        component: ShiftAssignmentComponent,
        pathMatch: 'full',
    }
];

@NgModule({
    imports: [RouterModule.forChild(routes)],
    exports: [RouterModule],
})
export class AttendanceRoutingModule {}
