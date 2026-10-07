import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { RegisterFaceComponent } from './register-face.component';

const routes: Routes = [
    {
        path: '',
        component: RegisterFaceComponent,
        pathMatch: 'full',
    },
];

@NgModule({
    imports: [RouterModule.forChild(routes)],
    exports: [RouterModule],
})
export class RegisterFaceRoutingModule {}
