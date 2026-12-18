import { Component, EventEmitter, Injector, OnInit, Output, ViewChild } from '@angular/core';
import { FormGroup, Validators } from '@angular/forms';
import { AppComponentBase } from '@shared/common/app-component-base';
import { AppointmentServiceProxy, CM_CUSTOMER_ENTITY, CM_EMPLOYEE_ENTITY, CustomerServiceProxy, EmployeeServiceProxy, MED_APPOINTMENT_ENTITY } from '@shared/service-proxies/service-proxies';
import { ModalDirective } from 'ngx-bootstrap/modal';
import { Subject } from 'rxjs';
import { tap, debounceTime, distinctUntilChanged, switchMap } from 'rxjs/operators';

export interface AppointmentPrefillOptions {
    doctorId?: string;
    plannedDate?: string; // YYYY-MM-DD
    content?: string;
    notes?: string;
}


@Component({
    selector: 'createAppointmentModal',
    templateUrl: './create-appointment-modal.component.html',
    styleUrls: ['./create-appointment-modal.component.scss']
})
export class CreateAppointmentModalComponent extends AppComponentBase implements OnInit {
    @ViewChild('createModal', { static: true }) modal!: ModalDirective;
    @Output() modalSave: EventEmitter<any> = new EventEmitter<any>();

    active = false;
    saving = false;
    appointmentForm!: MED_APPOINTMENT_ENTITY;
    // Data mẫu (Thực tế bạn sẽ gọi từ Service)
    listSlots = [];
    listDoctors: Array<CM_EMPLOYEE_ENTITY> = new Array<CM_EMPLOYEE_ENTITY>();
    listAssistants: Array<CM_EMPLOYEE_ENTITY> = new Array<CM_EMPLOYEE_ENTITY>();
    staffs = [];
    days: CalendarDay[] = [];
    today: any
    currentMonthText = '';
    viewDate: Date = new Date();
    hours: string[] = [];
    minutes: string[] = [];
    selectedDoctor: string | null = null;
    selectedAssistant1: string | null = null;
    selectedAssistant2: string | null = null;
    customer: CM_CUSTOMER_ENTITY = new CM_CUSTOMER_ENTITY;
    customers: CM_CUSTOMER_ENTITY[] = [];
    isHidenAssistant = false;
    hour = '';
    minute = '';
    selectedHour = '';
    selectedMinute = '';
    selectedCusId = '';
    listExistingAppointments: MED_APPOINTMENT_ENTITY[] = [];
    isDisabled = false;
    // 1. Khai báo Subject bắt sự kiện tìm kiếm
    customerSearch$ = new Subject<string>();
    selectedCustomerItem: CM_CUSTOMER_ENTITY | null = null; // Lưu giữ khách hàng đang chọn
    // Khai báo biến quản lý trạng thái loading
    isCustomerLoading = false;

    constructor(injector: Injector,
        private _appointmentService: AppointmentServiceProxy,
        private _customerService: CustomerServiceProxy,
        private _employeeService: EmployeeServiceProxy
    ) {
        super(injector);
        this.generateTimeOptions();
        this.initForm();
    }

    get rangeTimeDisplay(): string {
        if (!this.appointmentForm.apP_DATE) return;

        const dateVal = this.appointmentForm.apP_DATE;
        const hour = parseInt(this.appointmentForm.hour || '0');
        const minute = parseInt(this.appointmentForm.minute || '0');
        const duration = parseInt(this.appointmentForm.rangE_TIME.toString() || '0');

        if (!dateVal) return '';

        // Xử lý ngày hiển thị dd/MM/yyyy
        const d = new Date(dateVal);
        const datePart = `${d.getDate().toString().padStart(2, '0')}/${(d.getMonth() + 1).toString().padStart(2, '0')}/${d.getFullYear()}`;

        // Thời gian bắt đầu
        const startTime = `${hour.toString().padStart(2, '0')}:${minute.toString().padStart(2, '0')}`;

        // Tính thời gian kết thúc
        const endTimeDate = new Date();
        endTimeDate.setHours(hour);
        endTimeDate.setMinutes(minute + duration);
        const endTime = `${endTimeDate.getHours().toString().padStart(2, '0')}:${endTimeDate.getMinutes().toString().padStart(2, '0')}`;

        return `${datePart} ${startTime} -> ${endTime}`;
    }

    get freeHours() {
        return this.hours.filter(hour => {
            // Kiểm tra xem giờ này có nằm trong bất kỳ lịch hẹn nào (APPOINTMENT_TIME) của bác sĩ không
            const isBusy = this.listExistingAppointments.some(app =>
                app.apP_DOC_ID === this.appointmentForm.apP_DOC_ID &&
                app.hour.startsWith(hour) // So khớp 2 chữ số đầu của giờ
            );
            return !isBusy; // Chỉ giữ lại những giờ không bận
        });
    }
    get canPrevMonth(): boolean {
        const now = new Date();
        // Nếu năm hiển thị > năm hiện tại => cho lùi
        if (this.viewDate.getFullYear() > now.getFullYear()) return true;
        // Nếu cùng năm nhưng tháng hiển thị > tháng hiện tại => cho lùi
        if (this.viewDate.getFullYear() === now.getFullYear() &&
            this.viewDate.getMonth() > now.getMonth()) return true;
        return false; // Còn lại là không cho lùi
    }
    ngOnInit(): void {
        this.customerSearch$.pipe(
            debounceTime(300),
            distinctUntilChanged(),
            tap(() => this.isCustomerLoading = true), // 1. Bật tín hiệu Loading ngay khi người dùng gõ phím
            switchMap(keyword => this._customerService.cM_CUSTOMER_DROPDOWNLIST(keyword))
        ).subscribe({
            next: (res) => {
                this.customers = res;
                if (this.selectedCustomerItem && !this.customers.some(x => x.cuS_ID === this.selectedCustomerItem?.cuS_ID)) {
                    this.customers.unshift(this.selectedCustomerItem);
                }
                this.isCustomerLoading = false; // 2. Tắt tín hiệu Loading khi thành công
            },
            error: () => {
                this.isCustomerLoading = false; // 3. Tắt tín hiệu Loading nếu bị lỗi
            }
        });
    }

    initForm() {
        const now = new Date();
        this.appointmentForm = new MED_APPOINTMENT_ENTITY();
        const year = now.getFullYear();
        const month = (now.getMonth() + 1).toString().padStart(2, '0');
        const day = now.getDate().toString().padStart(2, '0');
        this.today = `${year}-${month}-${day}`;
        this.appointmentForm.apP_DATE = this.today;
        this.appointmentForm.hour = now.getHours().toString().padStart(2, '0');
        this.appointmentForm.minute = now.getMinutes().toString().padStart(2, '0');
        this.appointmentForm.rangE_TIME = 45;
        this.generateCalendar();
    }

    show(cus_ID: string, apP_ID?: string, prefill?: AppointmentPrefillOptions): void {
        this.active = true;

        this.appointmentForm = new MED_APPOINTMENT_ENTITY();
        if (apP_ID) {
            this._appointmentService.mED_APPOINTMENT_GetById(apP_ID).subscribe((result) => {
                this.appointmentForm = result;
                (this.appointmentForm as any).apP_DATE = new Date(result['apP_DATE']);
                this.selectedHour = this.appointmentForm.hour = this.appointmentForm.starT_TIME?.split(':')[0] || '';
                this.selectedMinute = this.appointmentForm.minute = this.appointmentForm.starT_TIME?.split(':')[1] || '';
                this.selectedCusId = this.appointmentForm.apP_CUST_ID || '';
                this.selectedDoctor = this.appointmentForm.apP_DOC_ID || '';
                this.selectedAssistant1 = this.appointmentForm.apP_ASSISTANT_ID_1 || '';
                this.selectedAssistant2 = this.appointmentForm.apP_ASSISTANT_ID_2 || '';
                if (this.appointmentForm.apP_STATUS != 'chua-den') {
                    this.isDisabled = false;
                }
                this.rangeTimeDisplay;
            });
        }
        else {
            const targetDate = prefill?.plannedDate || this.today;
            this.appointmentForm.apP_DATE = targetDate;
            this.appointmentForm.rangE_TIME = 45;
            if (prefill?.plannedDate) {
                const parsed = new Date(prefill.plannedDate);
                if (!isNaN(parsed.getTime())) {
                    this.viewDate = parsed;
                    this.generateCalendar();
                }
            }
            if (prefill?.doctorId) {
                this.selectedDoctor = prefill.doctorId;
            }
            if (prefill?.content || prefill?.notes) {
                const parts = [prefill.content, prefill.notes].filter(Boolean);
                this.appointmentForm.apP_CONTENT = parts.join('\n');
            }
        }
        this.loadDropdowns(cus_ID);
        this.modal.show();
    }

    close(result: boolean = false): void {
        this.modalSave.emit(true);
        // this.activeModal.close(result);
        this.active = false;
        this.modal.hide();
    }
    onDelete() {
        this.message.confirm(
            'Bạn có chắc chắn muốn xóa lịch hẹn này không?',
            'Xác nhận xóa',
            (isConfirmed) => {
                if (isConfirmed) {
                    this._appointmentService.mED_APPOINTMENT_Del(this.appointmentForm.apP_ID)
                        .subscribe(() => {
                            this.notify.success('Đã xóa lịch hẹn thành công');
                            this.close(true); // Đóng modal và báo cho component cha load lại grid
                        });
                }
            }
        );
    }

    save(): void {
        this.saving = true;
        if (!this.appointmentForm.hour || !this.appointmentForm.minute) {
            this.notify.error(this.l('Vui lòng chọn giờ và phút.'));
            this.saving = false;
            return;
        }
        if (!this.appointmentForm.apP_CONTENT) {
            this.notify.error(this.l('Vui lòng nhập nội dung lịch hẹn.'));
            this.saving = false;
            return;
        }
        const medDate = this.appointmentForm.apP_DATE;
        let formattedDate = '';
        if (medDate) {
            const d = new Date(medDate);
            const year = d.getFullYear();
            const month = ('0' + (d.getMonth() + 1)).slice(-2);
            const day = ('0' + d.getDate()).slice(-2);
            formattedDate = `${year}-${month}-${day}`; // Định dạng dd/MM/yyyy để gửi lên API nếu cần, hoặc giữ nguyên yyyy-MM-dd nếu API chấp nhận định dạng đó
        }
        this.appointmentForm.apP_ASSISTANT_ID_1 = this.selectedAssistant1 || undefined;
        this.appointmentForm.apP_ASSISTANT_ID_2 = this.selectedAssistant2 || undefined;
        this.appointmentForm.apP_DATE = formattedDate || undefined;
        this.appointmentForm.apP_DOC_ID = this.selectedDoctor || undefined;
        this.appointmentForm.apP_CUST_ID = this.customer.cuS_ID || undefined;
        this.appointmentForm.makeR_ID = this.appSession.user.userName?.toString() || undefined;
        this.appointmentForm.starT_TIME = `${this.appointmentForm.hour}:${this.appointmentForm.minute}`;
        this.appointmentForm.sloT_NAME = this.rangeTimeDisplay;
        this.appointmentForm.apP_CUST_ID = this.selectedCusId;
        if (!this.appointmentForm.apP_ID) {
            this._appointmentService.mED_APPOINTMENT_Ins(this.appointmentForm).subscribe(() => {
                this.notify.success(this.l('Thêm mới lịch hẹn thành công.'));
                this.close();
                this.modalSave.emit(null);
            }, () => {
                this.notify.error(this.l('Đã xảy ra lỗi khi lưu lịch hẹn.'));
                this.saving = false;
            });
        }
        else {
            this._appointmentService.mED_APPOINTMENT_Upd(this.appointmentForm).subscribe(() => {
                this.notify.info(this.l('Cập nhật lịch hẹn thành công.'));
                this.close();
                this.modalSave.emit(null);
            }, () => {
                this.notify.error(this.l('Đã xảy ra lỗi khi cập nhật lịch hẹn.'));
                this.saving = false;
            });
        }
    }

    onShown(): void { }

    loadExistingAppointments(docID: any): void {

        const medDate = this.appointmentForm.apP_DATE;
        const medDocId = docID; // Lấy giá trị bác sĩ đã chọn
        this.appointmentForm.apP_DOC_ID = docID || undefined;
        let formattedDate = '';

        if (medDate) {
            const d = new Date(medDate);
            const year = d.getFullYear();
            const month = ('0' + (d.getMonth() + 1)).slice(-2);
            const day = ('0' + d.getDate()).slice(-2);
            formattedDate = `${year}-${month}-${day}`; // Định dạng dd/MM/yyyy để gửi lên API nếu cần, hoặc giữ nguyên yyyy-MM-dd nếu API chấp nhận định dạng đó
        }

        // Chỉ gọi API khi đã chọn cả bác sĩ và ngày
        if (formattedDate && medDocId) {
            const searchParam = new MED_APPOINTMENT_ENTITY();
            searchParam.apP_DATE = formattedDate;
            searchParam.apP_DOC_ID = medDocId;
            searchParam.apP_STATUS = 'chua-den,da-den';

            this._appointmentService.mED_APPOINTMENT_Search(searchParam)
                .subscribe(res => {
                    // Nếu res là null hoặc undefined, gán thành mảng rỗng []
                    this.listExistingAppointments = res.items ?? [];;
                }, error => {
                    // Nếu lỗi API, gán mảng rỗng để không bị lỗi filter trên giao diện
                    this.listExistingAppointments = [];
                });
        } else {
            this.listExistingAppointments = [];
        }
    }
    onSearchCustomer(keyword: string): void {
        this.customerSearch$.next(keyword);
    }

    generateTimeOptions() {
        // Tạo mảng 24 giờ (00 - 23)
        for (let i = 7; i < 23; i++) {
            this.hours.push(i < 10 ? '0' + i : i.toString());
        }

        // Tạo mảng 60 phút (00 - 59)
        for (let i = 0; i < 60; i++) {
            this.minutes.push(i < 10 ? '0' + i : i.toString());
        }
    }

    generateCalendar() {
        const year = this.viewDate.getFullYear();
        const month = this.viewDate.getMonth(); // 0 = Tháng 1, 1 = Tháng 2, ..., 11 = Tháng 12

        const today = new Date();
        today.setHours(0, 0, 0, 0);

        const selectedDateInForm = this.appointmentForm.apP_DATE;

        const daysInMonth = new Date(year, month + 1, 0).getDate();
        const daysInPreviousMonth = new Date(year, month, 0).getDate();

        const dayOfWeek = new Date(year, month, 1).getDay();
        const startingDay = dayOfWeek === 0 ? 6 : dayOfWeek - 1;

        // Mảng 12 màu Gradient phong cách Luxury cho 12 tháng (Duy nhất & Không trùng lặp)
        const luxuryGradients = [
            'linear-gradient(135deg, #ff4e50 0%, #f9d423 100%)', // Tháng 1: Hổ phách ấm
            'linear-gradient(135deg, #00f2fe 0%, #4facfe 100%)', // Tháng 2: Cyber Neon
            'linear-gradient(135deg, #b12a5b 0%, #ff758c 100%)', // Tháng 3: Hồng Ruby
            'linear-gradient(135deg, #11998e 0%, #38ef7d 100%)', // Tháng 4: Xanh Ngọc Lục Bảo
            'linear-gradient(135deg, #8a2be2 0%, #4a00e0 100%)', // Tháng 5: Tím Hoàng Gia
            'linear-gradient(135deg, #f12711 0%, #f5af19 100%)', // Tháng 6: Cam Hoàng Hôn
            'linear-gradient(135deg, #00c6ff 0%, #0072ff 100%)', // Tháng 7: Xanh Đại Dương
            'linear-gradient(135deg, #134e5e 0%, #71b280 100%)', // Tháng 8: Xanh Rừng Già
            'linear-gradient(135deg, #f857a6 0%, #ff5858 100%)', // Tháng 9: Đỏ San Hô
            'linear-gradient(135deg, #ad5389 0%, #3c1053 100%)', // Tháng 10: Tím Thạch Anh
            'linear-gradient(135deg, #a8c0ff 0%, #3f2b96 100%)', // Tháng 11: Ngân Hà
            'linear-gradient(135deg, #1d976c 0%, #93f9b9 100%)'  // Tháng 12: Xanh Bạc Hà
        ];

        // Chọn màu gradient dựa trên chỉ số tháng hiện tại (Mỗi tháng 1 màu cố định sang trọng)
        const currentMonthGradient = luxuryGradients[month];

        this.days = [];

        // Điền các ngày của tháng trước
        for (let i = startingDay - 1; i >= 0; i--) {
            const prevDayValue = daysInPreviousMonth - i;
            const prevDate = new Date(year, month - 1, prevDayValue);

            this.days.push({
                value: prevDayValue,
                date: prevDate,
                isActive: false,
                isDisable: true,
                isFirstDayOfMonth: false,
                monthGradient: ''
            });
        }

        // Thêm các ngày trong tháng hiện tại
        for (let i = 1; i <= daysInMonth; i++) {
            const dateToCheck = new Date(year, month, i);
            const dateString = `${year}-${(month + 1).toString().padStart(2, '0')}-${i.toString().padStart(2, '0')}`;

            this.days.push({
                value: i,
                date: dateToCheck,
                isActive: dateString === selectedDateInForm,
                isDisable: dateToCheck < today,
                isFirstDayOfMonth: i === 1,
                monthGradient: currentMonthGradient // Gán màu vào đây
            });
        }
    }

    // Cập nhật hàm chọn ngày để chặn click vào ngày đã disable
    selectDate(day: any) {
        if (!day.value || day.isDisable) return; // Nếu bị disable thì thoát luôn, không cho chọn

        const d = day.date;
        const formatted = `${d.getFullYear()}-${(d.getMonth() + 1).toString().padStart(2, '0')}-${d.getDate().toString().padStart(2, '0')}`;

        this.appointmentForm.apP_DATE = formatted;
        this.generateCalendar();
        this.loadExistingAppointments(this.selectedDoctor);
    }
    prevMonth() {
        if (!this.canPrevMonth) return; // Chặn logic lùi
        this.viewDate = new Date(this.viewDate.getFullYear(), this.viewDate.getMonth() - 1, 1);
        this.generateCalendar();
    }

    // Sang tháng kế tiếp
    nextMonth() {
        this.viewDate = new Date(this.viewDate.getFullYear(), this.viewDate.getMonth() + 1, 1);
        this.generateCalendar();
    }

    getDayName(dateString: string): string {
        if (!dateString) return '';
        const date = new Date(dateString);
        const days = ['Chủ nhật', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'];
        return days[date.getDay()];
    }
    setToToday() {
        const now = new Date();
        // 1. Tạo chuỗi yyyy-MM-dd theo giờ địa phương
        const year = now.getFullYear();
        const month = (now.getMonth() + 1).toString().padStart(2, '0');
        const day = now.getDate().toString().padStart(2, '0');
        const formattedDate = `${year}-${month}-${day}`;

        // 2. Cập nhật giá trị vào Form
        this.appointmentForm.apP_DATE = formattedDate;

        // 3. Đưa view của lịch về tháng hiện tại
        this.viewDate = new Date();

        // 4. Render lại giao diện lịch
        this.generateCalendar();
    }

    setDuration(minutes: number): void {
        this.appointmentForm.rangE_TIME = minutes;
    }
    // isHourBusy(hour: string): boolean {
    //     return this.listExistingAppointments.some(app => 
    //         app.apP_DOC_ID === this.appointmentForm.apP_DOC_ID &&
    //         app.hour.startsWith(hour)
    //     );
    // }
    isHourBusy(hour: string): boolean {
        const medDate = this.appointmentForm.apP_DATE;
        if (!medDate) return false;

        // 1. Kiểm tra nếu giờ đó bác sĩ đã có lịch hẹn (Dữ liệu từ bảng MED_APPOINTMENT)
        const isBooked = this.listExistingAppointments.some(app =>
            app.apP_DOC_ID === this.appointmentForm.apP_DOC_ID &&
            app.starT_TIME?.startsWith(hour)
        );
        if (isBooked) return true;

        // 2. Kiểm tra nếu là ngày hôm nay thì set "Bận" cho những giờ đã qua
        const today = new Date();
        const selectedDate = new Date(medDate);

        // So sánh ngày (không so sánh giờ)
        const isToday = today.toDateString() === selectedDate.toDateString();

        if (isToday) {
            const currentHour = today.getHours();
            // Nếu giờ đang xét (hour) nhỏ hơn hoặc bằng giờ hiện tại thì set Busy
            if (parseInt(hour) <= currentHour) {
                return true;
            }
        }

        return false;
    }
    // Hàm kiểm tra một thời điểm cụ thể có bị trùng vào ca khám nào không
    isTimeSlotBusy(hour: string, minute: string): boolean {
        const checkTime = parseInt(hour) * 60 + parseInt(minute); // Quy đổi ra phút trong ngày

        return this.listExistingAppointments.some(app => {
            // 1. Lấy giờ bắt đầu của ca khám hiện có
            const [appH, appM] = (app.starT_TIME?.split(':').map(Number) || [0, 0]);
            const startTime = appH * 60 + appM;

            // 2. Tính giờ kết thúc dựa trên DURATION (mặc định 30 nếu không có)
            const endTime = startTime + (app.rangE_TIME || 30);

            // 3. Nếu thời điểm đang check nằm giữa Start và End thì là BẬN
            return checkTime >= startTime && checkTime < endTime;
        });
    }
    isTimeDisabled(hour: string, min: string): boolean {
        const medDate = this.appointmentForm.apP_DATE;
        if (!medDate) return false;

        // 1. Kiểm tra nếu bác sĩ đã có lịch hẹn (Dữ liệu từ MED_APPOINTMENT)
        if (this.isTimeSlotBusy(hour, min)) return true;

        // 2. Kiểm tra nếu là ngày hôm nay và thời gian đã trôi qua
        const today = new Date();
        const selectedDate = new Date(medDate);

        const isToday = today.toDateString() === selectedDate.toDateString();
        if (isToday) {
            const checkTime = parseInt(hour) * 60 + parseInt(min);
            const currentTime = today.getHours() * 60 + today.getMinutes();

            // Nếu thời gian đang xét nhỏ hơn hoặc bằng thời gian hiện tại
            if (checkTime <= currentTime) return true;
        }

        return false;
    }

    selectTime(hour: string, min: string) {
        if (!this.isTimeSlotBusy(hour, min)) {
            this.appointmentForm.hour = hour;
            this.appointmentForm.minute = min;
            this.selectedHour = hour;
            this.selectedMinute = min;
        }
    }

    selectHour(hour: string) {
        if (!this.isHourBusy(hour)) {
            // Nếu rảnh thì tự động điền vào form
            this.appointmentForm.hour = hour;
            this.selectedHour = hour;
            this.appointmentForm.minute = '00';
        }
    }
    getHourTooltip(hour: string): string {
        const today = new Date();
        const medDate = this.appointmentForm.apP_DATE;

        if (this.listExistingAppointments.some(app => app.starT_TIME?.startsWith(hour))) {
            return 'Bác sĩ đã có lịch hẹn';
        }

        if (medDate && new Date(medDate).toDateString() === today.toDateString()) {
            if (parseInt(hour) <= today.getHours()) {
                return 'Giờ này đã trôi qua';
            }
        }
        return 'Giờ còn trống';
    }
    private loadDropdowns(id?: string): void {
        if (id) {
            this._customerService.cM_CUSTOMER_GetById(id).subscribe(res => {
                this.selectedCustomerItem = res;
                this.customers = [res];
                this.selectedCusId = res.cuS_ID || '';
            });
        }
        else {
            this._customerService.cM_CUSTOMER_DROPDOWNLIST('').subscribe(res => this.customers = res);
        }
        this._employeeService.cM_EMPLOYEE_DROPDOWNLIST('Bác Sĩ').subscribe(res => {
            this.listDoctors = res;
            if (!this.selectedDoctor) {
                this.selectedDoctor = this.listDoctors.length > 0
                    ? this.listDoctors.reduce((max, current) =>
                        current.emP_NO > max.emP_NO ? current : max
                    ).emP_ID
                    : '';
            }
            this.loadExistingAppointments(this.selectedDoctor);
        });
        this._employeeService.cM_EMPLOYEE_DROPDOWNLIST('Điều Dưỡng').subscribe(res => this.listAssistants = res);
    }
}

interface CalendarDay {
    value: number | null;
    fullDate?: string;
    isActive?: boolean;
    date?: Date;
    isDisable?: boolean;
    isFirstDayOfMonth: boolean;
    monthGradient?: string;
}