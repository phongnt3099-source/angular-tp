import { Component, Injector, OnInit } from '@angular/core';
import { appModuleAnimation } from '@shared/animations/routerTransition';
import { AppComponentBase } from '@shared/common/app-component-base';
import { HttpClient } from '@angular/common/http';

import { ClinicNetworkServiceProxy, CM_CLINIC_NETWORK_ENTITY, CM_SHIFT_ENTITY, CM_HOLIDAY_ENTITY, HolidayServiceProxy, ShiftServiceProxy } from '@shared/service-proxies/service-proxies';


@Component({
    templateUrl: './attendance-config.component.html',
    styleUrls: ['./attendance-config.component.scss'],
    animations: [appModuleAnimation()]
})


export class AttendanceConfigComponent extends AppComponentBase implements OnInit {
    selectedTabIndex: number = 0;

    tabs = [
        { label: 'Mạng IP Phòng Khám', icon: 'flaticon-network', isDirty: false },
        { label: 'Ca Làm Việc', icon: 'flaticon-clock', isDirty: false },
        { label: 'Ngày Lễ / Ngày Nghỉ', icon: 'flaticon-calendar', isDirty: false }
    ];

    weekDays = [
        { value: '2', label: 'Thứ 2' },
        { value: '3', label: 'Thứ 3' },
        { value: '4', label: 'Thứ 4' },
        { value: '5', label: 'Thứ 5' },
        { value: '6', label: 'Thứ 6' },
        { value: '7', label: 'Thứ 7' },
        { value: '8', label: 'Chủ Nhật' }
    ];

    clinicNetworks: CM_CLINIC_NETWORK_ENTITY[] = [];
    shifts: CM_SHIFT_ENTITY[] = [];
    holidays: CM_HOLIDAY_ENTITY[] = [];

    constructor(
        injector: Injector,
        private _http: HttpClient,
        private clinicNetworkService: ClinicNetworkServiceProxy,
        private holidayService: HolidayServiceProxy,
        private shiftService: ShiftServiceProxy
    ) {
        super(injector);
        console.log(this);
    }

    ngOnInit(): void {
        this.loadTabData(0);
    }

    onTabChange(index: number): void {
        if (this.tabs[this.selectedTabIndex].isDirty) {
            this.message.confirm(
                'Bạn có các thay đổi chưa được lưu tại tab này. Bạn có muốn bỏ qua để chuyển tab?',
                'Xác nhận chuyển tab',
                (isConfirmed) => {
                    if (isConfirmed) {
                        this.tabs[this.selectedTabIndex].isDirty = false;
                        this.selectedTabIndex = index;
                        this.loadTabData(index);
                    }
                }
            );
            return;
        }
        this.selectedTabIndex = index;
        this.loadTabData(index);
    }

    markDirty(tabIndex: number): void {
        this.tabs[tabIndex].isDirty = true;
    }

    loadTabData(index: number): void {
        switch (index) {
            case 0:
                this.clinicNetworkService.cM_CLINIC_NETWORK_Search().subscribe(
                    (result) => {
                        this.clinicNetworks = (result || []).map((item: any) => ({
                            ...item,
                            isEditing: false
                        }));
                    }
                );
                break;
            case 1:
                this.shiftService.cM_SHIFT_Search().subscribe(
                    (result) => {
                        this.shifts = (result || []).map((item: any) => ({
                            ...item,
                            isEditing: false
                        }));
                    }
                );
                break;
            case 2:
                this.holidayService.cM_HOLIDAY_Search().subscribe(
                    (result) => {
                        this.holidays = (result || []).map((item: any) => ({
                            ...item,
                            isEditing: false
                        }));
                    }
                );
                break;
        }
    }
    isDaySelected(shift: any, dayValue: string): boolean {
        const days = shift.dayS_OF_WEEK || '';
        return days.split(',').includes(dayValue);
    }
    toggleShiftDay(shift: any, dayValue: string): void {
        if (!shift.dayS_OF_WEEK) {
            shift.dayS_OF_WEEK = shift.days_of_week || '';
        }
        let currentDays: string[] = shift.dayS_OF_WEEK ? shift.dayS_OF_WEEK.split(',').filter((d: string) => d) : [];

        if (currentDays.includes(dayValue)) {
            currentDays = currentDays.filter((d: string) => d !== dayValue);
        } else {
            currentDays.push(dayValue);
        }
        shift.dayS_OF_WEEK = currentDays.join(',');
    }

    saveClinicNetwork(item: CM_CLINIC_NETWORK_ENTITY): void {
        // Tích hợp gọi AppService thực tế ở đây
        if (!item) return;
        if (item.id) {
            this.clinicNetworkService.cM_CLINIC_NETWORK_Upd(item).subscribe(
                (result) => {
                    if (result.result == '0') {
                        this.notify.success('Cập nhật mạng IP thành công!');
                        item.isEditing = false;
                        this.tabs[this.selectedTabIndex].isDirty = false;
                    }
                    else {
                        this.notify.error('Có lỗi xảy ra khi lưu mạng IP.' + (result.errorDesc || ''));
                    }
                },
                (error) => {
                    this.notify.error('Có lỗi xảy ra khi lưu mạng IP. Vui lòng thử lại.');
                }
            );
            return;
        }
        else {
            this.clinicNetworkService.cM_CLINIC_NETWORK_Ins(item).subscribe(
                (result) => {
                    if (result.result == '0') {
                        this.notify.success('Cập nhật mạng IP thành công!');
                        item.isEditing = false;
                        this.tabs[this.selectedTabIndex].isDirty = false;
                    }
                    else {
                        this.notify.error('Có lỗi xảy ra khi lưu mạng IP.' + (result.errorDesc || ''));
                    }
                },
                (error) => {
                    this.notify.error('Có lỗi xảy ra khi lưu mạng IP. Vui lòng thử lại.');
                });
        }
    }

    saveShift(shift: CM_SHIFT_ENTITY): void {
        if ( shift.alloW_BREAK) {
        const breakStart =  shift.breaK_START_TIME;
        const breakEnd =  shift.breaK_END_TIME;
        const checkIn = shift.checK_IN_TIME;
        const checkOut = shift.checK_OUT_TIME;

        if (breakStart && breakEnd) {
            if (breakStart >= breakEnd) {
                this.notify.warn('Thời gian bắt buộc phải thỏa mãn: Giờ bắt đầu nghỉ phải nhỏ hơn giờ kết thúc nghỉ.');
                return;
            }
            if (checkIn && breakStart < checkIn) {
                this.notify.warn('Giờ bắt đầu nghỉ không được trước giờ vào ca.');
                return;
            }
            if (checkOut && breakEnd > checkOut) {
                this.notify.warn('Giờ kết thúc nghỉ không được vượt quá giờ ra ca.');
                return;
            }
        } else if (shift.alloW_BREAK) {
            this.notify.warn('Vui lòng nhập đầy đủ khoảng thời gian nghỉ giữa ca.');
            return;
        }
    }
        if (shift.shifT_ID) {
            this.shiftService.cM_SHIFT_Upd(shift).subscribe(
                (result) => {
                    if (result.result == '0') {
                        this.notify.success('Cập nhật ca làm việc thành công!');
                        shift.isEditing = false;
                    }
                    else {
                        this.notify.error('Có lỗi xảy ra khi lưu ca làm việc.' + (result.errorDesc || ''));
                    }
                },
                (error) => {
                    this.notify.error('Có lỗi xảy ra khi lưu ca làm việc. Vui lòng thử lại.');
                }
            );
            return;
        }
        else {
            const cleanPayload = JSON.parse(JSON.stringify(shift));
            this.shiftService.cM_SHIFT_Ins(cleanPayload).subscribe(
                (result) => {
                    if (result.result == '0') {
                        this.notify.success('Cập nhật ca làm việc thành công!');
                        shift.isEditing = false;
                        this.tabs[this.selectedTabIndex].isDirty = false;
                    }
                    else {
                        this.notify.error('Có lỗi xảy ra khi lưu ca làm việc.' + (result.errorDesc || ''));
                    }
                },

                (error) => {
                    this.notify.error('Có lỗi xảy ra khi lưu ca làm việc. Vui lòng thử lại.');
                });
        }
        shift.isEditing = false;
    }

    saveHoliday(holiday: CM_HOLIDAY_ENTITY): void {
        if (!holiday) return;

        if (!holiday.froM_DATE) {
            this.notify.warn('Vui lòng chọn ngày bắt đầu.');
            return;
        }

        if (!holiday.tO_DATE) {
            this.notify.warn('Vui lòng chọn ngày kết thúc.');
            return;
        }

        if (!holiday.holidaY_NAME) {
            this.notify.warn('Vui lòng nhập tên dịp lễ.');
            return;
        }
        if (holiday.froM_DATE && holiday.tO_DATE && holiday.froM_DATE > holiday.tO_DATE) {
            this.notify.warn('Ngày kết thúc không được nhỏ hơn ngày bắt đầu.');
            return;
        }
        if (holiday.holidaY_ID) {
            this.holidayService.cM_HOLIDAY_Upd(holiday).subscribe(
                (result) => {
                    if (result.result == '0') {
                        this.notify.success('Cập nhật ngày lễ thành công!');
                        holiday.isEditing = false;
                        this.tabs[this.selectedTabIndex].isDirty = false;
                    }
                    else {
                        this.notify.error('Có lỗi xảy ra khi lưu ngày lễ.' + (result.errorDesc || ''));
                    }
                },
                (error) => {
                    this.notify.error('Có lỗi xảy ra khi lưu ngày lễ. Vui lòng thử lại.');
                }
            );
            return;
        }
        else {
            this.holidayService.cM_HOLIDAY_Ins(holiday).subscribe(
                (result) => {
                    if (result.result == '0') {
                        this.notify.success('Thêm ngày lễ thành công!');
                        holiday.isEditing = false;
                        this.tabs[this.selectedTabIndex].isDirty = false;
                        this.loadTabData(2);
                    }
                    else {
                        this.notify.error('Có lỗi xảy ra khi lưu ngày lễ.' + (result.errorDesc || ''));
                    }
                },
                (error) => {
                    this.notify.error('Có lỗi xảy ra khi lưu ngày lễ. Vui lòng thử lại.');
                }
            );
        }
        
    }
    // Hàm lấy địa chỉ IP hiện tại của máy đang thao tác tại phòng khám
    fetchCurrentIp(item: CM_CLINIC_NETWORK_ENTITY): void {
        this.spinnerService.show();
        this.clinicNetworkService.getCurrentClientIp().subscribe(
            (response) => {
                if (response) {
                    item.alloweD_IP = response;
                    this.notify.success(`Đã lấy thành công IP: ${response}`);
                }
                this.spinnerService.hide();
            },
            (error) => {
                this.notify.error('Không thể lấy địa chỉ IP hiện tại. Vui lòng nhập thủ công.');
                this.spinnerService.hide();
            }
        );
    }

    openAddNew(): void {
        switch (this.selectedTabIndex) {
            case 0:
                // Thêm dòng mới cho Mạng IP Phòng Khám
                let newClinicNetwork: CM_CLINIC_NETWORK_ENTITY = new CM_CLINIC_NETWORK_ENTITY();
                newClinicNetwork.alloweD_IP = '';
                newClinicNetwork.description = '';
                newClinicNetwork.isEditing = true;
                this.clinicNetworks.unshift(newClinicNetwork);

                this.markDirty(0);
                this.notify.info('Đã thêm dòng Mạng IP mới');
                break;

            case 1:

                let newShift: CM_SHIFT_ENTITY = new CM_SHIFT_ENTITY();
                newShift.isEditing = true;
                this.shifts.unshift(newShift);

                this.markDirty(1);
                this.notify.info('Đã thêm ca làm việc mới');
                break;

            case 2:
                // Thêm ngày lễ mới
                let newHoliday: CM_HOLIDAY_ENTITY = new CM_HOLIDAY_ENTITY();
                newHoliday.holidaY_ID = '';
                newHoliday.holidaY_NAME = '';
                newHoliday.holidaY_DATE = '';
                newHoliday.isEditing = true;
                this.holidays.unshift(newHoliday);

                this.markDirty(2);
                this.notify.info('Đã thêm ngày lễ mới');
                break;
        }
    }
    deleteClinicNetwork(item: any): void {
        if (!item.id) {
            const index = this.clinicNetworks.indexOf(item);
            if (index > -1) {
                this.clinicNetworks.splice(index, 1);
            }
            return;
        }

        this.message.confirm(
            `Bạn có chắc chắn muốn xóa mạng phòng khám "${item.organizationName || ''}" không?`,
            'Xác nhận xóa',
            (isConfirmed) => {
                if (isConfirmed) {
                    this.clinicNetworkService.cM_CLINIC_NETWORK_Del(item.id).subscribe((result) => {
                        if (result.result == '0') {
                            this.notify.success('Đã xóa thành công');
                            this.loadTabData(0);
                        }
                        else {
                            this.notify.error(result.errorDesc || 'Có lỗi xảy ra khi xóa mạng phòng khám. Vui lòng thử lại.');
                        }
                    });
                }
            }
        );
    }
    deleteHoliday(holiday: CM_HOLIDAY_ENTITY): void {
        if (!holiday.holidaY_ID) {
            const index = this.holidays.indexOf(holiday);
            if (index > -1) {
                this.holidays.splice(index, 1);
            }
            return;
        }

        this.message.confirm(
            `Bạn có chắc chắn muốn xóa ngày lễ "${holiday.holidaY_NAME || holiday.holidaY_ID}" không?`,
            'Xác nhận xóa',
            (isConfirmed) => {
                if (isConfirmed) {
                    this.holidayService.cM_HOLIDAY_Del(holiday.holidaY_ID).subscribe((result: any) => {
                        if (result && result.result === '-1') {
                            this.notify.error(result.errorDesc || 'Có lỗi xảy ra khi xóa ngày lễ.');
                            return;
                        }
                        this.notify.success('Đã xóa ngày lễ thành công');
                        this.loadTabData(2);
                    });
                }
            }
        );
    }
    deleteShift(shift: CM_SHIFT_ENTITY): void {
    const shiftId =  shift.shifT_ID;
    if (!shiftId) {
        const index = this.shifts.indexOf(shift);
        if (index > -1) {
            this.shifts.splice(index, 1);
        }
        return;
    }

    this.message.confirm(
        `Bạn có chắc chắn muốn xóa ca làm việc "${shift.shifT_NAME || shiftId}" không?`,
        'Xác nhận xóa',
        (isConfirmed) => {
            if (isConfirmed) {
                this.shiftService.cM_SHIFT_Del(shiftId).subscribe((result: any) => {
                    if (result && result.result === '-1') {
                        this.notify.error(result.errorDesc || 'Có lỗi xảy ra khi xóa ca làm việc.');
                        return;
                    }
                    this.notify.success('Đã xóa ca làm việc thành công');
                    this.loadTabData(1);
                });
            }
        }
    );
}

// Khi người dùng thay đổi ngày bắt đầu (FROM_DATE)
onFromDateChange(holiday: any): void {
    // Nếu ngày kết thúc (TO_DATE) trống hoặc nhỏ hơn ngày bắt đầu mới, tự động gán bằng ngày bắt đầu
    if (!holiday.TO_DATE || holiday.TO_DATE < holiday.FROM_DATE) {
        holiday.TO_DATE = holiday.FROM_DATE;
    }
}
// Thêm mới một dòng ngày lễ tạm thời trên giao diện
addNewHoliday(): void {
    let newHoliday: CM_HOLIDAY_ENTITY = new CM_HOLIDAY_ENTITY();
    newHoliday.isEditing = true;

    this.holidays.unshift(newHoliday);
}
}