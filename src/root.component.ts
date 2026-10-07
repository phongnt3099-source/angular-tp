import { Component, OnInit } from '@angular/core';
import { NgxSpinnerTextService } from '@app/shared/ngx-spinner-text.service';

@Component({
    selector: 'app-root',
    template: `
        <router-outlet></router-outlet>
        <ngx-spinner type="ball-clip-rotate" size="medium" color="#5ba7ea">
            <p *ngIf="ngxSpinnerText">{{ getSpinnerText() }}</p>
        </ngx-spinner>
    `,
})
export class RootComponent implements OnInit {
    ngxSpinnerText: NgxSpinnerTextService;

    constructor(_ngxSpinnerText: NgxSpinnerTextService) {
        this.ngxSpinnerText = _ngxSpinnerText;
    }

    ngOnInit(): void {
        this.registerGlobalNotificationListener();
    }

    private registerGlobalNotificationListener(): void {
        abp.event.on('abp.notifications.received', (userNotification) => {
            // 1. Phát âm thanh thông báo ngay cả khi đang ở màn hình Session Lock
            try {
                const audio = new Audio('assets/sounds/thienphuc-notify.mp3');
                audio.play().catch(err => console.warn('Trình duyệt chặn autoplay:', err));
            } catch (e) {
                console.error('Audio play error:', e);
            }

            // 2. Hiển thị popup Toastr
            if (userNotification?.notification?.data?.message) {
                abp.notify.warn(userNotification.notification.data.message);
            }
        });
    }

    getSpinnerText(): string {
        return this.ngxSpinnerText.getText();
    }
}
