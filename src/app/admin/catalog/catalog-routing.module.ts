import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { ProcedureGroupListComponent } from './procedure-group/procedure-group-list.component';
import { ProcedureListComponent } from './procedure/procedure-list.component';
import { ProcedureRiskListComponent } from './procedure-risk/procedure-risk-list.component';

const routes: Routes = [
    {
        path: 'procedure-group',
        component: ProcedureGroupListComponent,
        data: { permission: 'Pages.Common.ServiceType' },
        pathMatch: 'full',
    },
    {
        path: 'procedure',
        component: ProcedureListComponent,
        data: { permission: 'Pages.Common.Service' },
        pathMatch: 'full',
    },
    {
        path: 'procedure-risk',
        component: ProcedureRiskListComponent,
        data: { permission: 'Pages.Common.ProcedureRisk' },
        pathMatch: 'full',
    },
];

@NgModule({
    imports: [RouterModule.forChild(routes)],
    exports: [RouterModule],
})
export class CatalogRoutingModule {}
