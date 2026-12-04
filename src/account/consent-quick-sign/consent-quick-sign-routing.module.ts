import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { ConsentQuickSignComponent } from './consent-quick-sign.component';

const routes: Routes = [
  {
    path: '',
    component: ConsentQuickSignComponent
  }
];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule]
})
export class ConsentQuickSignRoutingModule {}
