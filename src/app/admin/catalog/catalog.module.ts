import { CommonModule } from '@angular/common';
import { NgModule } from '@angular/core';
import { AdminSharedModule } from '@app/admin/shared/admin-shared.module';
import { SharedDropdownComponent } from '@app/components/shared-dropdown/shared-dropdown.component';
import { AppSharedModule } from '@app/shared/app-shared.module';
import { HeaderComponent } from '@shared/components/header/header.component';
import {
    MedConsentServiceProxy,
    ServiceServiceProxy,
    ServiceTypeServiceProxy,
} from '@shared/service-proxies/service-proxies';
import { InputSwitchModule } from 'primeng/inputswitch';
import { TableModule } from 'primeng/table';
import { CatalogRoutingModule } from './catalog-routing.module';
import { ProcedureGroupListComponent } from './procedure-group/procedure-group-list.component';
import { ProcedureListComponent } from './procedure/procedure-list.component';
import { CreateOrEditProcedureRiskModalComponent } from './procedure-risk/create-or-edit-procedure-risk-modal.component';
import { ProcedureRiskListComponent } from './procedure-risk/procedure-risk-list.component';

@NgModule({
    declarations: [
        ProcedureGroupListComponent,
        ProcedureListComponent,
        ProcedureRiskListComponent,
        CreateOrEditProcedureRiskModalComponent,
    ],
    imports: [
        CommonModule,
        AppSharedModule,
        AdminSharedModule,
        SharedDropdownComponent,
        HeaderComponent,
        InputSwitchModule,
        TableModule,
        CatalogRoutingModule,
    ],
    providers: [
        ServiceTypeServiceProxy,
        ServiceServiceProxy,
        MedConsentServiceProxy,
    ],
})
export class CatalogModule {}
