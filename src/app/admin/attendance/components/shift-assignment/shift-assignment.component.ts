import { Component, HostListener, Injector, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { appModuleAnimation } from '@shared/animations/routerTransition';
import { AppComponentBase } from '@shared/common/app-component-base';
import { ChangeDetectorRef } from '@angular/core';
import { CM_EMPLOYEE_SHIFT_ENTITY, CM_EMPLOYEE_SHIFT_SearchInput, CM_SHIFT_ENTITY, EmployeeServiceProxy, EmployeeShiftServiceProxy, ShiftServiceProxy } from '@shared/service-proxies/service-proxies';
import { BatchEmployeeModalComponent } from './modal/batch-employee-modal.component';
import tippy from 'tippy.js';

@Component({
  templateUrl: './shift-assignment.component.html',
  styleUrls: ['./shift-assignment.component.scss'],
  animations: [appModuleAnimation()],
})
export class ShiftAssignmentComponent extends AppComponentBase implements OnInit {
  @ViewChild('batchEmployeeModal', { static: true }) batchEmployeeModal: BatchEmployeeModalComponent;

  filterText = '';
  // Tự động lấy tháng hiện tại theo chuẩn MM/YYYY (ví dụ: '09/2026')
  currentMonth = this.getCurrentMonthString();
  showMonthDropdown = false;
  currentYear = new Date().getFullYear();

  assignmentList: any[] = [];
  masterShifts: CM_SHIFT_ENTITY[] = [];
  saving: boolean = false;

  weekDays = [
    { label: 'T2', fullName: 'Thứ Hai', value: 2 },
    { label: 'T3', fullName: 'Thứ Ba', value: 3 },
    { label: 'T4', fullName: 'Thứ Tư', value: 4 },
    { label: 'T5', fullName: 'Thứ Năm', value: 5 },
    { label: 'T6', fullName: 'Thứ Sáu', value: 6 },
    { label: 'T7', fullName: 'Thứ Bảy', value: 7 },
    { label: 'CN', fullName: 'Chủ Nhật', value: 8 }
  ];

  monthDays: number[] = [];
  blankDaysBefore: number[] = [];
  private tippyInstances: any[] = [];
  private shiftLookup: { [id: string]: CM_SHIFT_ENTITY } = {};
  private dayLabelCache: { [day: number]: string } = {};
  private _saveDraftTimer: any;

  constructor(
    injector: Injector,
    private cdr: ChangeDetectorRef,
    private shiftService: ShiftServiceProxy,
    private employeeShiftService: EmployeeShiftServiceProxy,
    private employeeService: EmployeeServiceProxy
  ) {
    super(injector);
  }
  // Đóng dropdown khi click ra ngoài
  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent) {
    const target = event.target as HTMLElement;
    if (!target.closest('.custom-month-picker-wrapper')) {
      this.showMonthDropdown = false;
    }
  }


  ngOnInit(): void {
    this.loadMasterShifts();
    this.generateMonthDays();
    this.loadEmployeeShifts();
    this.checkAndRestoreDraft();
  }


  getCurrentMonthString(): string {
    const now = new Date();
    const month = now.getMonth() + 1;
    const year = now.getFullYear();
    const formattedMonth = month < 10 ? '0' + month : month;
    return `${year}-${formattedMonth}`;
  }

  formatDisplayMonth(monthStr: string): string {
    if (!monthStr || !monthStr.includes('-')) return monthStr;
    const [year, month] = monthStr.split('-');
    return `${month}/${year}`;
  }

  loadMasterShifts() {
    this.shiftService.cM_SHIFT_Search().subscribe((result: any) => {
      this.masterShifts = (result || []).map((item: any) => ({
        ...item,
        isExisting: false
      }));

      this.shiftLookup = {};
      this.masterShifts.forEach(s => {
        if (s.shifT_ID) {
          this.shiftLookup[s.shifT_ID] = s;
        }
      });
    });
  }

  generateMonthDays() {
    if (!this.currentMonth || !this.currentMonth.includes('-')) {
      this.monthDays = [];
      this.blankDaysBefore = [];
      return;
    }

    const parts = this.currentMonth.split('-');
    const year = parseInt(parts[0], 10);
    const month = parseInt(parts[1], 10);

    const totalDays = new Date(year, month, 0).getDate();
    this.monthDays = Array.from({ length: totalDays }, (_, i) => i + 1);

    // Tính xem ngày mùng 1 của tháng rơi vào thứ mấy để căn ô đệm
    // JavaScript getDay(): 0 là Chủ Nhật, 1 là Thứ 2, ..., 6 là Thứ 7
    const firstDayOfWeek = new Date(year, month - 1, 1).getDay();

    // Quy đổi sang hệ thống cột bắt đầu từ Thứ 2 (T2: 0 ô trống, T3: 1 ô trống, ..., CN: 6 ô trống)
    let emptyCount = firstDayOfWeek === 0 ? 6 : firstDayOfWeek - 1;
    this.blankDaysBefore = Array.from({ length: emptyCount }, (_, i) => i);
  }

  loadEmployeeShifts(): void {
    const filterInput = new CM_EMPLOYEE_SHIFT_SearchInput();
    filterInput.keyword = this.filterText;
    filterInput.applY_MONTH = this.currentMonth;

    this.employeeShiftService.cM_EMPLOYEE_SHIFT_Search(filterInput).subscribe({
      next: (result: any) => {
        const listData = result?.items ?? result ?? [];
        const mapData = new Map<string, any>();

        listData.forEach((item: any) => {
          const empId = item.emP_ID || item.EMP_ID;
          if (!empId) return;

          const assignType = item.assignmenT_TYPE || item.assignmentType || 'FIXED';
          const shiftId = item.shifT_ID;
          const daysStr = item.dayS_OF_WEEK || '';

          // Kiểm tra nếu nhân sự này chưa có trong map thì khởi tạo mới
          if (!mapData.has(empId)) {
            const newItem = {
              ...item,
              emP_ID: empId,
              emP_NAME: item.emP_NAME || item.EMP_NAME,
              emP_PHONE: item.emP_PHONE || item.EMP_PHONE,
              emP_CCCD: item.emP_CCCD || item.EMP_CCCD,
              currentMonth: item.applY_MONTH || this.currentMonth,
              assignmentType: assignType,
              expireDate: null,
              schedule: {},      // Dành cho ca cố định tuần
              monthSchedule: {}, // Dành cho lịch linh hoạt tháng
              isExisting: true,
              monthDays: [],
              blankDaysBefore: [],
              expirE_DATE: null,
              isNew: false
            };

            if (assignType === 'FLEX') {
              this.calculateItemMonthDays(newItem);
            }

            mapData.set(empId, newItem);
          }

          const empObj = mapData.get(empId);

          if (daysStr) {
            daysStr.split(',').forEach((part: string) => {
              const [dayRaw, shiftRaw] = part.split(':');
              const dayKey = (dayRaw || '').trim();
              const shiftVal = (shiftRaw || shiftId || '').trim();

              if (!dayKey || !shiftVal) return;

              if (assignType === 'FIXED') {
                empObj.schedule[dayKey] = shiftVal;
              } else {
                empObj.monthSchedule[dayKey] = shiftVal;
              }
            });
          }
        });

        this.assignmentList = Array.from(mapData.values());
      },
      error: (err) => {
        console.error('Lỗi khi tải danh sách phân công ca:', err);
        abp.message.error('Không thể tải dữ liệu phân công ca. Vui lòng thử lại sau.', 'Lỗi hệ thống');
      }
    });
  }

  applyFixedQuickFill(item: any, event: any) {
    if (!event || !event.target) return;
    const val = event.target.value;
    if (!item.schedule) item.schedule = {};

    if (val === 'OFF') {
      item.schedule = {};
      this.notify.info('Đã đặt nghỉ toàn bộ tuần.');
      event.target.value = '';
      return;
    }

    if (val) {
      const selectedShift = this.masterShifts.find(s => s.shifT_ID === val);
      const daysOfWeekConfig = selectedShift ? selectedShift.dayS_OF_WEEK : null;
      const shiftName = selectedShift ? selectedShift.shifT_NAME : 'Ca làm việc';

      if (selectedShift && daysOfWeekConfig) {
        const activeDays = daysOfWeekConfig.split(',').map((d: string) => d.trim());


        this.weekDays.forEach(day => {

          if (activeDays.includes(day.value.toString())) {
            item.schedule[day.value] = val;
          } else {
            delete item.schedule[day.value];
          }
        });

        this.notify.success(`Đã áp dụng ca ${shiftName} theo lịch định sẵn của ca!`);
      } else {
        this.weekDays.forEach(day => { item.schedule[day.value] = val; });
        this.notify.success('Đã áp dụng ca cố định cho toàn bộ tuần!');
      }
    }

    event.target.value = '';
    this.saveDraftToLocalStorage();
  }

  applyMonthQuickFill(item: any, event: any) {
    if (!event || !event.target) return;
    const val = event.target.value;
    if (!item.monthSchedule) item.monthSchedule = {};

    if (val === 'OFF') {
      item.monthSchedule = {};
      this.notify.info('Đã xóa sạch lịch trực trong tháng.');
      event.target.value = '';
      return;
    }

    if (val) {
      const selectedShift = this.masterShifts.find(s => s.shifT_ID === val);
      const daysOfWeekConfig = selectedShift ? selectedShift.dayS_OF_WEEK : null;
      const shiftName = selectedShift ? selectedShift.shifT_NAME : 'Ca làm việc';

      if (!item.monthDays || item.monthDays.length === 0) {
        this.calculateItemMonthDays(item);
      }

      let year: number, month: number;
      if (item.currentMonth && item.currentMonth.includes('-')) {
        const parts = item.currentMonth.split('-');
        year = parseInt(parts[0], 10);
        month = parseInt(parts[1], 10) - 1; // Date object nhận tháng từ 0-11
      } else {
        const now = new Date();
        year = now.getFullYear();
        month = now.getMonth();
      }

      if (selectedShift && daysOfWeekConfig) {
        const activeDaysOfWeek = daysOfWeekConfig.split(',').map((d: string) => d.trim());

        let appliedCount = 0;
        item.monthDays.forEach((day: number) => {
          const dateObj = new Date(year, month, day);
          let jsDay = dateObj.getDay();

          let mappedDayValue = '';
          if (jsDay === 0) {
            mappedDayValue = '8'; // Chủ Nhật
          } else {
            mappedDayValue = (jsDay + 1).toString(); // Thứ 2 -> 7
          }

          // Kiểm tra xem ngày trong tháng có thuộc cấu hình của ca không
          if (activeDaysOfWeek.includes(mappedDayValue)) {
            item.monthSchedule[day] = val;
            appliedCount++;
          } else {
            delete item.monthSchedule[day];
          }
        });

        this.notify.success(`Đã áp dụng ca ${shiftName} cho ${appliedCount} ngày làm việc phù hợp trong tháng!`);
      } else {
        // Fallback nếu ca không cấu hình dayS_OF_WEEK thì áp dụng toàn bộ ngày của tháng đó
        item.monthDays.forEach((d: number) => { item.monthSchedule[d] = val; });
        this.notify.success('Đã set trước ca trực cho toàn bộ tháng thành công!');
      }
    }

    event.target.value = '';
    this.scheduleSaveDraft();
  }

  getDayShift(item: any, dayValue: number): string | null {
    if (!item.schedule) item.schedule = {};
    const val = item.schedule[dayValue];
    return (val && val !== 'OFF') ? val : null;
  }

  setDayShift(item: any, dayValue: number, shiftId: any) {
    if (!item.schedule) item.schedule = {};
    if (shiftId === null || shiftId === 'null' || shiftId === '' || shiftId === 'OFF') {
      delete item.schedule[dayValue];
    } else {
      item.schedule[dayValue] = shiftId;
    }
    this.saveDraftToLocalStorage();
  }

  getMonthCellCode(item: any, day: number): string {
    if (!item.monthSchedule) return '-';
    const shiftId = item.monthSchedule[day];
    if (!shiftId || shiftId === 'null') return '-';
    if (shiftId === 'OFF') return 'OFF';
    return this.getShiftShortName(shiftId);
  }

  getMonthCellClass(item: any, day: number): string {
    if (!item.monthSchedule) item.monthSchedule = {};
    const shiftId = item.monthSchedule[day];

    if (!shiftId || shiftId === 'null') {
      return 'day-empty';
    }

    if (shiftId === 'OFF') {
      return 'day-off';
    }

    return 'has-shift';
  }

  getMonthCellTooltip(item: any, day: number): string {
    if (!item.monthSchedule) item.monthSchedule = {};
    const shiftId = item.monthSchedule[day];

    if (!shiftId || shiftId === 'null') return 'Chưa xếp ca';
    if (shiftId === 'OFF') return 'Nghỉ (Không trực)';

    const found = this.shiftLookup[shiftId]
      || this.masterShifts.find(s => s.shifT_ID === shiftId);

    if (!found) return `Ca ${shiftId}`;

    const timeIn = (found.checK_IN_TIME || '').substring(0, 5);
    const timeOut = (found.checK_OUT_TIME || '').substring(0, 5);
    const timeStr = timeIn && timeOut ? ` (${timeIn} - ${timeOut})` : '';

    return `${found.shifT_NAME || 'Ca'}${timeStr}`;
  }

  openDayPickerModal(item: any, day: number, event: MouseEvent) {
    if (!item.monthSchedule) item.monthSchedule = {};
    const currentSelectedShiftId = item.monthSchedule[day];

    const target = event.currentTarget as HTMLElement;
    const displayMonth = item.currentMonth || this.currentMonth;

    let optionsHtml = `<div class="shift-picker-popover">
      <div class="popover-header">
        <span>Chọn ca trực</span>
        <span class="date-badge">Ngày ${day} - ${this.formatDisplayMonth(displayMonth)}</span>
      </div>`;

    this.masterShifts.forEach(shift => {
      const timeIn = (shift.checK_IN_TIME || '').substring(0, 5);
      const timeOut = (shift.checK_OUT_TIME || '').substring(0, 5);
      const timeStr = timeIn && timeOut ? `${timeIn} - ${timeOut}` : '';
      const isActive = currentSelectedShiftId === shift.shifT_ID;

      // Tự động phân loại icon dựa trên tên ca
      let iconClass = 'fa-clock';
      const nameLower = (shift.shifT_NAME || '').toLowerCase();

      if (nameLower.includes('tối') || nameLower.includes('đêm')) {
        iconClass = 'fa-moon';
      } else if (nameLower.includes('sáng')) {
        iconClass = 'fa-sun';
      } else if (nameLower.includes('hành chính') || nameLower.includes('hc')) {
        iconClass = 'fa-briefcase';
      } else if (nameLower.includes('full') || nameLower.includes('toàn thời gian')) {
        iconClass = 'fa-business-time'; // Hoặc dùng 'fa-user-tie'
      }

      optionsHtml += `<button class="shift-option-item ${isActive ? 'is-active-shift' : ''}" data-shift-id="${shift.shifT_ID}">
            <div class="shift-info-left">
                <div class="shift-icon-box">
                    <i class="fa-solid ${iconClass}"></i>
                </div>
                <div class="shift-name-text">
                    <span class="main-name">${shift.shifT_NAME || 'Ca'}</span>
                </div>
            </div>
            ${timeStr ? `<span class="shift-time-sub">${timeStr}</span>` : ''}
        </button>`;
    });

    optionsHtml += `<button class="shift-option-item off-option ${!currentSelectedShiftId ? 'is-active-shift' : ''}" data-shift-id="OFF">
        <div class="shift-info-left">
            <div class="shift-icon-box">
                <i class="fa-solid fa-ban"></i>
            </div>
            <span class="main-name">Nghỉ (Không trực)</span>
        </div>
    </button></div>`;
    const self = this;
    const instance = tippy(target, {
      content: optionsHtml,
      allowHTML: true,
      interactive: true,
      trigger: 'click',
      placement: 'top',
      theme: 'luxury-shift',
      appendTo: document.body,
      animation: 'shift-away',
      onShow(instance) {
        setTimeout(() => {
          const buttons = instance.popper.querySelectorAll('[data-shift-id]');
          buttons.forEach(btn => {
            btn.addEventListener('click', (e: any) => {
              const selectedId = e.currentTarget.getAttribute('data-shift-id');
              if (selectedId === 'OFF') {
                delete item.monthSchedule[day];
              } else {
                item.monthSchedule[day] = selectedId;
              }
              self.scheduleSaveDraft();
              instance.destroy();

              const idx = self.tippyInstances.indexOf(instance);
              if (idx > -1) self.tippyInstances.splice(idx, 1);
            });
          });
        }, 50);
      },
      onHidden(instance) {
        const idx = self.tippyInstances.indexOf(instance);
        if (idx > -1) self.tippyInstances.splice(idx, 1);
      }
    });

    this.tippyInstances.push(instance);
    instance.show();
  }

  getMonthlyTotalShifts(item: any): number {
    if (!item.monthSchedule) return 0;
    return Object.values(item.monthSchedule)
      .filter((v: any) => v && v !== 'OFF' && v !== 'null')
      .length;
  }

  getWeeklyCount(item: any): number {
    if (!item.schedule) return 0;
    return Object.values(item.schedule).filter((val: any) => val && val !== 'OFF' && val !== 'null').length;
  }

  getInitials(name: string): string {
    if (!name) return 'NV';
    const tokens = name.trim().split(/\s+/);
    return tokens.length > 1 ? (tokens[0][0] + tokens[tokens.length - 1][0]).toUpperCase() : tokens[0][0].toUpperCase();
  }

  openAddModal() {
    this.employeeShiftService.getAllActiveEmployees().subscribe((result: any) => {
      const employees = result.items || result || [];

      // 2. Mở Modal và truyền danh sách sang
      this.batchEmployeeModal.show(employees);
    });
  }
  onBatchEmployeesSelected(selectedEmployees: any[]) {
    let addedCount = 0;

    selectedEmployees.forEach(emp => {
      // Kiểm tra xem nhân sự này đã có trong danh sách hiển thị chưa (tránh trùng lặp)
      const exists = this.assignmentList.some(x => x.emP_ID === emp.emP_ID);
      if (!exists) {
        this.assignmentList.unshift({
          emP_ID: emp.emP_ID,
          emP_NAME: emp.emP_NAME,
          emP_PHONE: emp.emP_PHONE,
          emP_CCCD: emp.emP_CCCD,
          assignmentType: 'FIXED', // Mặc định kiểu cố định tuần
          currentMonth: this.currentMonth,
          schedule: {},
          monthSchedule: {},
          isExisting: false,
          isNew: true
        });
        addedCount++;
      }
    });

    if (addedCount > 0) {
      this.notify.success(`Đã thêm thành công ${addedCount} nhân sự vào bảng phân công!`);
    } else {
      this.notify.info('Các nhân sự được chọn đã tồn tại trong danh sách.');
    }
  }

  deleteItem(item: any) {
    this.message.confirm('Bạn có chắc chắn muốn xóa phân công ca này?', 'Xác nhận', (isConfirmed) => {
      if (isConfirmed) {
        // Trường hợp 1: Nhân sự mới thêm chưa lưu DB -> Chỉ cần xóa trên giao diện & local storage
        if (item.isNew) {
          this.assignmentList = this.assignmentList.filter(x => x !== item);
          this.notify.success('Đã xóa thành công.');
          this.saveDraftToLocalStorage();
          return;
        }

        // Trường hợp 2: Nhân sự đã có trong DB
        this.employeeShiftService.cM_EMPLOYEE_SHIFT_Del(item.emP_ID, item.assignmenT_TYPE, item.currentMonth).subscribe({
          next: (res: any) => {
            // Kiểm tra kết quả trả về từ store (Result = '1' là thành công)
            if (res && (res.result === '1' || res.Result === '1')) {
              this.assignmentList = this.assignmentList.filter(x => x !== item);
              this.notify.success('Đã xóa thành công.');
              this.saveDraftToLocalStorage();
            } else {
              // Nếu store trả về Result = '0' hoặc '-1' kèm thông báo lỗi
              const errorMsg = res?.errorDesc || res?.ErrorDesc || 'Không thể xóa phân công ca này.';
              this.notify.error(errorMsg);
            }
          },
          error: (err) => {
            console.error('Lỗi khi xóa phân công ca:', err);
            this.notify.error('Lỗi kết nối hoặc lỗi hệ thống.');
          }
        });
      }
    });
  }

  saveAllAssignments(): void {
    if (!this.assignmentList || this.assignmentList.length === 0) {
      this.notify.warn('Chưa có nhân sự nào trong danh sách phân công!', 'Cảnh báo');
      return;
    }

    const inputPayload: CM_EMPLOYEE_SHIFT_ENTITY[] = [];

    // Chỉ lấy các ca được HR chủ động bật, thay đổi hoặc thêm mới (tối ưu performance tuyệt đối)
    this.assignmentList.forEach(item => {
      const scheduleObj = item.assignmentType === 'FIXED'
        ? (item.schedule || {})
        : (item.monthSchedule || {});

      Object.keys(scheduleObj).forEach(dayKey => {
        const shiftId = scheduleObj[dayKey];

        // Kiểm tra xem ca này có được bật/chọn mới hoặc thay đổi so với ban đầu không
        // (Nếu là nhân sự thêm mới thì tất cả ca được chọn đều là mới)
        if (shiftId && shiftId !== 'OFF' && shiftId !== 'null') {
          const entity = new CM_EMPLOYEE_SHIFT_ENTITY();

          entity.emP_ID = item.emP_ID;
          entity.assignmenT_TYPE = item.assignmentType;
          entity.applY_MONTH = item.currentMonth;
          entity.shifT_ID = shiftId;
          entity.dayS_OF_WEEK = dayKey;
          entity.isactive = '1';
          entity.expirE_DATE = item.assignmentType === 'FIXED' ? (item.expireDate || null) : null;

          inputPayload.push(entity);
        }
      });
    });

    if (inputPayload.length === 0) {
      this.notify.warn('Không có thay đổi hoặc ca trực nào được bật để lưu!', 'Cảnh báo');
      return;
    }

    this.saving = true;

    this.employeeShiftService.cM_EMPLOYEE_SHIFT_InsOrUpd(inputPayload).subscribe({
      next: (result: any) => {
        this.saving = false;

        // Lấy phần tử kết quả đầu tiên trả về từ Store/Service
        const res = result && result.length > 0 ? result[0] : null;

        const resultCode = res?.result || res?.Result;
        const errorMsg = res?.errorDesc || res?.ErrorDesc || 'Có lỗi xảy ra.';

        if (resultCode === '-1' || resultCode === '0') {
          this.notify.error(errorMsg, 'Lỗi thao tác');
          return;
        }

        // Thành công
        this.notify.success('Đã lưu bảng phân công ca thành công!', 'Thành công');
        this.clearDraft();
        this.loadEmployeeShifts();
      },
      error: (error) => {
        this.saving = false;
        console.error('Lỗi khi lưu phân công ca:', error);
        this.notify.error('Không thể kết nối đến máy chủ. Vui lòng thử lại sau.');
      }
    });
  }

  parseDaysToSchedule(daysString: string): { [key: string]: string } {
    const schedule: { [key: string]: string } = {};
    if (!daysString) return schedule;

    daysString.split(',').forEach(item => {
      const [dayKey, shiftValue] = item.split(':');
      if (dayKey && shiftValue) {
        schedule[dayKey.trim()] = shiftValue.trim();
      }
    });
    return schedule;
  }

  getDayOfWeekLabel(day: number): string {
    if (this.dayLabelCache[day] !== undefined) return this.dayLabelCache[day];

    const parts = this.currentMonth.split('-');
    const dateObj = new Date(parseInt(parts[1]), parseInt(parts[0]) - 1, day);
    const labels = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
    this.dayLabelCache[day] = labels[dateObj.getDay()];
    return this.dayLabelCache[day];
  }

  getShiftShortName(shiftId: string): string {
    if (!shiftId || shiftId === 'OFF') return '-';

    const shift = this.shiftLookup[shiftId]
      || this.masterShifts.find(s => s.shifT_ID === shiftId);
    if (!shift) return '-';


    if (shift.shifT_NAME) {
      const initials = shift.shifT_NAME
        .trim()
        .split(/\s+/)
        .map((w: string) => w[0])
        .join('')
        .toUpperCase()
        .substring(0, 4);
      if (initials) return initials;
    }

    if (shift.checK_IN_TIME) {
      return shift.checK_IN_TIME.substring(0, 5);
    }

    return 'Ca';
  }

  changeItemMonth(item: any, step: number) {
    if (!item.currentMonth) {
      item.currentMonth = "2026-10";
    }

    let year: number, month: number;

    if (item.currentMonth.includes('-')) {
      const parts = item.currentMonth.split('-');
      year = parseInt(parts[0], 10);
      month = parseInt(parts[1], 10);
    } else {
      const parts = item.currentMonth.split('/');
      month = parseInt(parts[0], 10);
      year = parseInt(parts[1], 10);
    }

    if (isNaN(month) || isNaN(year)) {
      const now = new Date();
      year = now.getFullYear();
      month = now.getMonth() + 1;
    }

    month += step;
    if (month > 12) {
      month = 1;
      year++;
    } else if (month < 1) {
      month = 12;
      year--;
    }

    const formattedMonth = month < 10 ? '0' + month : month;
    // Lưu lại theo chuẩn YYYY-MM khớp tuyệt đối với DB
    item.currentMonth = `${year}-${formattedMonth}`;

    // Tính toán lại lưới ngày cho riêng nhân sự này
    this.calculateItemMonthDays(item);

    this.loadEmployeeShiftForMonth(item);
  }

  calculateItemMonthDays(item: any) {
    if (!item.currentMonth) {
      item.monthDays = [];
      item.blankDaysBefore = [];
      return;
    }

    let year: number, month: number;

    // Kiểm tra nếu chuỗi theo chuẩn YYYY-MM (VD: "2026-10")
    if (item.currentMonth.includes('-')) {
      const parts = item.currentMonth.split('-');
      year = parseInt(parts[0], 10);
      month = parseInt(parts[1], 10);
    }
    // Nếu theo chuẩn MM/YYYY cũ (VD: "10/2026")
    else if (item.currentMonth.includes('/')) {
      const parts = item.currentMonth.split('/');
      month = parseInt(parts[0], 10);
      year = parseInt(parts[1], 10);
    } else {
      item.monthDays = [];
      item.blankDaysBefore = [];
      return;
    }

    if (isNaN(month) || isNaN(year)) {
      item.monthDays = [];
      item.blankDaysBefore = [];
      return;
    }

    const totalDays = new Date(year, month, 0).getDate();
    item.monthDays = Array.from({ length: totalDays }, (_, i) => i + 1);

    const firstDayOfWeek = new Date(year, month - 1, 1).getDay();
    let emptyCount = firstDayOfWeek === 0 ? 6 : firstDayOfWeek - 1;
    item.blankDaysBefore = Array.from({ length: emptyCount }, (_, i) => i);
  }

  loadEmployeeShiftForMonth(item: any) {
    item.monthSchedule = {};
    this.employeeShiftService.cM_EMPLOYEE_SHIFT_GetByEmpAndMonth(item.emP_ID, item.currentMonth).subscribe({
      next: (result: any) => {

        const dataList = result?.items ?? result ?? [];
        dataList.forEach((dbItem: any) => {
          const shiftId = dbItem.shifT_ID || dbItem.SHIFT_ID;
          const daysStr = dbItem.dayS_OF_WEEK || dbItem.DAYS_OF_WEEK || '';

          if (daysStr) {
            daysStr.split(',').forEach((part: string) => {
              const [dayRaw, shiftRaw] = part.split(':');
              const dayKey = (dayRaw || '').trim();
              const shiftVal = (shiftRaw || shiftId || '').trim();
              if (dayKey && shiftVal) {
                item.monthSchedule[dayKey] = shiftVal;
              }
            });
          }
        });
      },
      error: (err) => {
        console.error('Lỗi khi tải dữ liệu ca theo tháng của nhân sự:', err);
      }
    });
  }

  saveDraftToLocalStorage() {
    if (!this.currentMonth) return;
    const draftKey = this.getDraftKey();
    if (!draftKey) return;

    const slimAssignmentList = this.assignmentList.map(item => ({
      emP_ID: item.emP_ID,
      emP_NAME: item.emP_NAME,
      emP_PHONE: item.emP_PHONE,
      emP_CCCD: item.emP_CCCD,
      assignmentType: item.assignmentType,
      currentMonth: item.currentMonth,
      schedule: item.schedule || {},
      monthSchedule: item.monthSchedule || {},
      isExisting: item.isExisting,
      isNew: item.isNew,
      expirE_DATE: item.expirE_DATE || null
    }));

    const draftData = {
      assignmentList: slimAssignmentList,
      selectedMonth: this.currentMonth,
      updatedAt: new Date().toISOString()
    };

    let serialized: string;
    try {
      serialized = JSON.stringify(draftData);
    } catch (stringifyError) {
      console.error('Không thể serialize draft (circular reference?):', stringifyError);
      return;
    }

    try {
      localStorage.setItem(draftKey, serialized);
    } catch (storageError) {
      console.error('Không thể ghi LocalStorage (hết dung lượng?):', storageError);
    }
  }
  clearDraft() {
    const draftKey = this.getDraftKey();
    if (draftKey) localStorage.removeItem(draftKey);
  }
  onChangeAssignmentType(item: any, newType: string) {
    if (item.assignmentType === newType) return;
    item.assignmentType = newType;

    if (newType === 'FIXED' && item.isNew) {
      item.monthSchedule = {};
    } else if (newType === 'FLEX' && item.isNew) {
      item.schedule = {};
    }

    if (newType === 'FLEX') {
      item.currentMonth = this.currentMonth;
      this.calculateItemMonthDays(item);
    }

    this.saveDraftToLocalStorage();
  }
  ngOnDestroy(): void {
    if (this.tippyInstances && this.tippyInstances.length > 0) {
      this.tippyInstances.forEach(inst => {
        if (inst && typeof inst.destroy === 'function') {
          inst.destroy();
        }
      });
      this.tippyInstances = [];
    }
  }
  trackByEmpId(index: number, item: any): string {
    return item.emP_ID;
  }

  trackByFn(index: number, item: any): number {
    return index;
  }

  trackByMonthDay(index: number, day: number): number {
    return day;
  }
  // Đóng mở popup chọn tháng
  toggleMonthDropdown(event: MouseEvent) {
    event.stopPropagation();
    this.showMonthDropdown = !this.showMonthDropdown;
    if (this.showMonthDropdown && this.currentMonth) {
      const parts = this.currentMonth.split('-');
      if (parts.length === 2) {
        this.currentYear = parseInt(parts[0], 10);
      }
    }
  }

  // Thay đổi năm
  changeYear(step: number) {
    this.currentYear += step;
  }

  // Kiểm tra tháng đang được chọn
  isSelectedMonth(month: number): boolean {
    if (!this.currentMonth) return false;
    const parts = this.currentMonth.split('-');
    const m = parseInt(parts[1], 10);
    const y = parseInt(parts[0], 10);
    return m === month && y === this.currentYear;
  }

  // Chọn tháng cụ thể
  selectMonth(month: number) {
    const formattedMonth = month < 10 ? '0' + month : month;
    this.currentMonth = `${this.currentYear}-${formattedMonth}`;
    this.showMonthDropdown = false;

    // Tự động gọi lại hàm tìm kiếm dữ liệu khi đổi tháng xong
    this.loadEmployeeShifts();
  }


  private checkAndRestoreDraft() {
    if (!this.currentMonth) return;
    const draftKey = this.getDraftKey();
    if (!draftKey) return;

    const savedDraft = localStorage.getItem(draftKey);

    if (savedDraft) {
      abp.message.confirm(
        `Hệ thống tìm thấy dữ liệu phân công ca đang làm dở của tháng <b>${this.currentMonth}</b>. Bạn có muốn khôi phục lại không?`,
        'Khôi phục dữ liệu nháp',
        (isConfirmed: boolean) => {
          if (isConfirmed) {
            try {
              const parsed = JSON.parse(savedDraft);
              const restoredList = parsed.assignmentList || [];

              //  Tái tạo monthDays / blankDaysBefore cho FLEX item
              restoredList.forEach((item: any) => {
                if (item.assignmentType === 'FLEX') {
                  this.calculateItemMonthDays(item);
                }
              });

              this.assignmentList = restoredList;
              abp.notify.success('Đã khôi phục dữ liệu nháp thành công!');
            } catch (e) {
              abp.notify.error('Lỗi khi đọc dữ liệu nháp.');
              this.loadEmployeeShifts();
            }
          } else {
            localStorage.removeItem(draftKey);
            this.loadEmployeeShifts();
          }
        },
        { isHtml: true }
      );
    } else {
      this.loadEmployeeShifts();
    }
  }
  private scheduleSaveDraft(): void {
    if (this._saveDraftTimer) clearTimeout(this._saveDraftTimer);
    this._saveDraftTimer = setTimeout(() => this.saveDraftToLocalStorage(), 500);
  }
  private getDraftKey(): string {
    if (!this.currentMonth) return '';
    const normalized = this.currentMonth.replace(/[\/\-]/g, '_');
    return `shift_assignment_draft_${normalized}`;
  }

}