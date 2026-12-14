import { Component, Input, Output, EventEmitter } from '@angular/core';
import packageInfo from '../../../../package.json';

@Component({
  selector: 'app-header',
  standalone: true,
  templateUrl: './header.component.html',
  styleUrls: ['./header.component.scss']
})
export class HeaderComponent {
  appVersion: string = packageInfo.version;
  @Input() permission: boolean = false;
  @Input() activeView: string = 'timeGridWeek'; 
  @Input() buttonText: string = '';
  @Input() title: string = '';
  @Input() showPrint: boolean = false;
  @Input() printButtonText: string = 'In hoá đơn';
  @Input() showConsent: boolean = false;
  @Input() consentButtonText: string = 'Ký cam kết';
  @Input() isAllConsentSigned: boolean = false;

  @Output() viewChanged = new EventEmitter<string>();
  @Output() addClicked = new EventEmitter<void>();
  @Output() printClicked = new EventEmitter<void>();
  @Output() consentClicked = new EventEmitter<void>();

  onAddClick() {
    this.addClicked.emit();
  }
  onPrintClick() {
    this.printClicked.emit();
  }
  onConsentClick() {
    this.consentClicked.emit();
  }
}
