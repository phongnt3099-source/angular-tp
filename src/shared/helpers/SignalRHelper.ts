import { AppConsts } from '@shared/AppConsts';
import { LocalStorageService } from '@shared/utils/local-storage.service';

export class SignalRHelper {
    static initSignalR(callback?: () => void): void {
        new LocalStorageService().getItem(AppConsts.authorization.encrptedAuthTokenName, function (err, value) {
            // Lấy token chuẩn (hỗ trợ cả dạng string lẫn object)
            let encryptedAuthToken = typeof value === 'string' ? value : value?.token;
    
            abp.signalr = {
                autoConnect: true, // Đổi thành TRUE để tự động kết nối ngay khi nạp script
                connect: undefined,
                hubs: undefined,
                qs: encryptedAuthToken
                    ? AppConsts.authorization.encrptedAuthTokenName + '=' + encodeURIComponent(encryptedAuthToken)
                    : '',
                remoteServiceBaseUrl: AppConsts.remoteServiceBaseUrl,
                startConnection: undefined,
                url: '/signalr',
                withUrlOptions: {}
            };
    
            // Nếu script đã được nạp trước đó thì chỉ cần gọi connect
            if (document.querySelector(`script[src*="abp.signalr-client.js"]`)) {
                if (abp.signalr.connect) {
                    abp.signalr.connect();
                }
                if (callback) {
                    callback();
                }
                return;
            }
    
            let script = document.createElement('script');
            script.onload = () => {
                if (callback) {
                    callback();
                }
            };
    
            script.src = AppConsts.appBaseUrl + '/assets/abp/abp.signalr-client.js';
            document.head.appendChild(script);
        });
    }

    static updateQueryString(encryptedAuthToken: string): void {
        if (!abp?.signalr) {
            return;
        }

        abp.signalr.qs = encryptedAuthToken
            ? AppConsts.authorization.encrptedAuthTokenName + '=' + encodeURIComponent(encryptedAuthToken)
            : '';
    }
}
