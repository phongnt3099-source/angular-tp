import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AppSharedModule } from '@app/shared/app-shared.module';
import { ConsentQuickSignComponent } from './consent-quick-sign.component';
import { ConsentQuickSignRoutingModule } from './consent-quick-sign-routing.module';
import { MedConsentServiceProxy } from '@shared/service-proxies/service-proxies';

@NgModule({
  declarations: [ConsentQuickSignComponent],
  imports: [
    CommonModule,
    FormsModule,
    AppSharedModule,
    ConsentQuickSignRoutingModule
  ],
  providers: [
    MedConsentServiceProxy
  ]
})
export class ConsentQuickSignModule { }
