import { NgModule } from '@angular/core';
import { AppSharedModule } from '@app/shared/app-shared.module';
import { AccountSharedModule } from '@account/shared/account-shared.module';
import { RegisterFaceComponent } from './register-face.component';
import { RegisterFaceRoutingModule } from './register-face-routing.module';
import { AttendanceServiceProxy } from '@shared/service-proxies/service-proxies';

@NgModule({
    declarations: [RegisterFaceComponent],
    imports: [AppSharedModule, AccountSharedModule, RegisterFaceRoutingModule ],
    providers: [AttendanceServiceProxy]
})
export class RegisterFaceModule {}
