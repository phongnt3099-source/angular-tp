import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { ElectronicMedicalRecordListComponent } from './electronic-medical-record-list.component';

const routes: Routes = [
    {
        path: '',
        component: ElectronicMedicalRecordListComponent,
        pathMatch: 'full',
    },
];

@NgModule({
    imports: [RouterModule.forChild(routes)],
    exports: [RouterModule],
})
export class ElectronicMedicalRecordRoutingModule {}