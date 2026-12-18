/* eslint-disable eqeqeq */
/* eslint-disable no-trailing-spaces */
import { Component, ElementRef, HostListener, Injector, NgZone, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { appModuleAnimation } from '@shared/animations/routerTransition';
import { AppComponentBase } from '@shared/common/app-component-base';
import { FullCalendarComponent } from '@fullcalendar/angular';
import { CalendarOptions } from '@fullcalendar/core';
import { LazyLoadEvent } from 'primeng/api';
import { Paginator } from 'primeng/paginator';
import { finalize } from 'rxjs/operators';
import { Router } from '@node_modules/@angular/router';
import dayGridPlugin from '@fullcalendar/daygrid';
import timeGridPlugin from '@fullcalendar/timegrid';
import interactionPlugin from '@fullcalendar/interaction';
import * as tippy from 'tippy.js';
import Swal from 'sweetalert2';
import { CreateAppointmentModalComponent } from './create-appointment-modal.component';
import { AppointmentServiceProxy, MED_APPOINTMENT_ENTITY, MED_APPOINTMENT_RANGE_INPUT } from '@shared/service-proxies/service-proxies';
const tippyDefault = (tippy as any).default || tippy;
@Component({
  templateUrl: './appointment-list.component.html',
  styleUrls: ['./appointment-list.component.scss'],
  animations: [appModuleAnimation()]
})

export class AppointmentComponentsComponent extends AppComponentBase implements OnInit, OnDestroy {
  @ViewChild('paginator', { static: true }) paginator!: Paginator;
  @ViewChild('calendar') calendarComponent!: FullCalendarComponent;
  @ViewChild('createAppointmentModal', { static: true }) createAppointmentModal!: CreateAppointmentModalComponent;
  @ViewChild('calendarViewport') calendarViewportRef?: ElementRef<HTMLElement>;

  // Drag-to-edge auto-paging (Desktop & Mobile)
  isDraggingEvent = false;
  activeDragEdge: 'prev' | 'next' | null = null;
  edgeHoldProgress = 0; // 0..100
  edgeCountdownSeconds = 3;
  edgeJustTriggered: 'prev' | 'next' | null = null;
  readonly edgeHoldDurationMs = 3000;
  private edgeTickTimer: any = null;
  private edgeHoldStartedAt = 0;
  private boundPointerMove = (e: PointerEvent | MouseEvent | TouchEvent) => this.onGlobalDragMove(e);
  private boundPointerEnd = () => this.stopDragEdgeTracking();


  currentView = 'timeGridWeek';
  private isManualViewSelection = false;
  currentDateTitle = '';
  calendarZoom = 1;
  readonly minZoom = 0.75;
  readonly maxZoom = 2.5;
  private pinchStartDistance: number | null = null;
  private pinchStartZoom = 1;
  displayMode: 'calendar' | 'library' = 'calendar'; // Mặc định xem lịch
  isLoading = false;
  filterInput: MED_APPOINTMENT_ENTITY = new MED_APPOINTMENT_ENTITY();
  appointments: MED_APPOINTMENT_ENTITY[] = [];
  disable = false;
  private currentRangeStart = '';
  private currentRangeEnd = '';

  // Danh sách trạng thái chuẩn 6 bước
  statusConfigs: any = {
    'chua-den': { label: 'Chưa đến', color: '#94a3b8', icon: 'fa-user-clock' },
    'da-den': { label: 'Đã đến', color: '#4f46e5', icon: 'fa-user-check' },
    'khong-den': { label: 'Không đến', color: '#f59e0b', icon: 'fa-user-times' },
    'done-pay': { label: 'Hoàn thành', color: '#10b981', icon: 'fa-file-invoice-dollar' },
    'da-ve': { label: 'Đã về', color: '#6366f1', icon: 'fa-door-open' },
    'huy': { label: 'Hủy lịch', color: '#ef4444', icon: 'fa-trash-alt' }
  };


  // 1. Logic cho VIEW LỊCH
  calendarOptions: CalendarOptions = {
    // 1. Cấu hình Giao diện & Ngôn ngữ
    plugins: [dayGridPlugin, timeGridPlugin, interactionPlugin],
    initialView: 'timeGridWeek', // Mặc định xem theo tuần
    views: {
      timeGridThreeDay: {
        type: 'timeGrid',
        duration: { days: 3 },
        buttonText: '3 ngày'
      }
    },
    datesSet: (arg) => {
      const startDate = new Date(arg.start);
      const endDate = new Date(arg.end);
      endDate.setDate(endDate.getDate() - 1); // arg.end của FullCalendar là exclusive

      const nextTitle = arg.view.title;
      const nextView = arg.view.type;
      const nextRangeStart = this.formatDateIso(startDate);
      const nextRangeEnd = this.formatDateIso(endDate);

      // Đẩy sang microtask để tránh NG0100 khi FullCalendar bắn datesSet ngay trong lúc Angular đang check view
      Promise.resolve().then(() => {
        this.currentDateTitle = nextTitle;
        this.currentView = nextView;
        this.currentRangeStart = nextRangeStart;
        this.currentRangeEnd = nextRangeEnd;
        this.loadAppointmentsToCalendar();
      });
    },
    locale: 'vi',                // Tiếng Việt
    firstDay: 1,                 // Bắt đầu tuần từ Thứ 2
    slotMinTime: '08:00:00',     // Thời gian bắt đầu phòng khám
    slotMaxTime: '23:00:00',     // Thời gian đóng cửa
    height: 'auto',
    allDaySlot: false,           // Ẩn hàng "Cả ngày" để lịch gọn hơn

    // 2. Tùy chỉnh Header của Lịch (Vì mình đã có Header riêng nên ẩn cái này đi)
    headerToolbar: false,

    // 3. Hiệu ứng và Tương tác
    editable: true,               // Cho phép kéo thả cuộc hẹn
    droppable: true,
    selectable: true,             // Cho phép click vào ô trống để đặt lịch
    selectMirror: true,
    dragScroll: true,             // Tự động cuộn lịch khi kéo event tới mép trên/dưới hoặc trái/phải
    longPressDelay: 0,            // Giảm trễ để bắt đầu kéo nhanh hơn
    eventLongPressDelay: 0,       // Thời gian trễ (ms) để bắt đầu hành động kéo
    dayMaxEvents: false,          // Không ẩn thẻ thống kê ở chế độ Tháng
    nowIndicator: true,           // Vạch đỏ chỉ thời gian hiện tại
    slotDuration: '00:30:00',     // Mỗi ô là 30 phút
    snapDuration: '00:01:00',     // Bước nhảy là 1 phút thay vì 30 phút
    slotLabelInterval: '01:00',
    slotEventOverlap: false,
    contentHeight: 'auto',        // Để lịch tự co giãn theo nội dung
    expandRows: true,
    dragRevertDuration: 0,

    // 4. LOGIC QUAN TRỌNG: Gắn Tippy.js
    eventDidMount: (info) => {
      // 4a. Chế độ Tháng -> Gắn tooltip hover hiển thị tên bệnh nhân cho từng dòng thống kê
      if (info.event.extendedProps['isSummary']) {
        const rows = info.el.querySelectorAll('.tp-month-stat-row[data-names]');
        rows.forEach((rowEl: Element) => {
          const title = rowEl.getAttribute('data-title') || '';
          const namesRaw = rowEl.getAttribute('data-names') || '';
          const count = rowEl.getAttribute('data-count') || '0';

          tippyDefault(rowEl as HTMLElement, {
            content: this.buildMonthTooltipHtml(title, count, namesRaw),
            allowHTML: true,
            interactive: false,
            trigger: 'mouseenter focus',
            theme: 'luxury-shift',
            placement: 'right',
            animation: 'shift-away',
            appendTo: document.body,
            maxWidth: 300
          });
        });
        return;
      }

      // 4b. Chế độ Ngày / 3 Ngày / Tuần -> Gắn menu click 6 trạng thái như cũ
      tippyDefault(info.el, {
        content: () => this.createQuickStatusMenu(info.event),
        allowHTML: true,
        interactive: true,
        trigger: 'click',
        theme: 'light-border',
        placement: 'right-start',
        animation: 'shift-away',
        appendTo: document.body
      });
    },

    // Dọn dẹp Tippy khi chuyển tháng/tuần/ngày để tránh rò rỉ bộ nhớ
    eventWillUnmount: (info) => {
      const el: any = info.el;
      if (el?._tippy) {
        el._tippy.destroy();
      }
      el?.querySelectorAll('.tp-month-stat-row').forEach((row: any) => {
        if (row._tippy) {
          row._tippy.destroy();
        }
      });
    },

    // Click vào ô thống kê Tháng -> Nhảy thẳng sang chế độ Ngày của ngày đó
    eventClick: (info) => {
      if (info.event.extendedProps['isSummary']) {
        const dateStr = info.event.extendedProps['appDate'];
        if (dateStr) {
          this.isManualViewSelection = true;
          this.currentView = 'timeGridDay';
          this.calendarComponent.getApi().changeView('timeGridDay', dateStr);
        }
      }
    },

    // 4.1 Thêm class vào body để thông báo trạng thái đang kéo
    eventDragStart: (info) => {
      document.body.classList.add('is-dragging-appointment');
      this.startDragEdgeTracking();
    },

    eventDragStop: (info) => {
      document.body.classList.remove('is-dragging-appointment');
      this.stopDragEdgeTracking();
    },

    // 5. Xử lý khi kéo thả (Cập nhật giờ hẹn)
    eventDrop: (info) => {
      this.handleEventUpdate(info);
    },

    // 6. Xử lý khi thay đổi thời lượng (Kéo dài/thu ngắn ca khám)
    eventResize: (info) => {
      this.handleEventUpdate(info);
    },

    // 7. Render giao diện từng event
    eventContent: (arg) => {
      // 7a. Render dạng thống kê cho chế độ Tháng
      if (arg.event.extendedProps['isSummary']) {
        const s = arg.event.extendedProps['summary'];
        const container = document.createElement('div');
        container.className = 'tp-month-summary-card';
        container.innerHTML = `
          <div class="tp-month-stat-row is-total"
               data-title="Tất cả ca khám"
               data-count="${s.totaL_COUNT || 0}"
               data-names="${this.escapeAttr(s.alL_NAMES)}">
            <span class="stat-label d-inline-flex align-items-center gap-1"><i class="fas fa-calendar-check"></i><span>Tổng ca</span></span>
            <span class="stat-badge">${s.totaL_COUNT || 0}</span>
          </div>
          ${this.renderMonthStatRow('Chưa đến', s.chuA_DEN_COUNT, s.chuA_DEN_NAMES, '#64748b')}
          ${this.renderMonthStatRow('Đã đến', s.dA_DEN_COUNT, s.dA_DEN_NAMES, '#4f46e5')}
          ${this.renderMonthStatRow('Không đến', s.khonG_DEN_COUNT, s.khonG_DEN_NAMES, '#f59e0b')}
          ${this.renderMonthStatRow('Hoàn tất', s.hoaN_TAT_COUNT, s.hoaN_TAT_NAMES, '#10b981')}
          ${this.renderMonthStatRow('Đã về', s.dA_VE_COUNT, s.dA_VE_NAMES, '#6366f1')}
          ${this.renderMonthStatRow('Hủy lịch', s.huY_LICH_COUNT, s.huY_LICH_NAMES, '#ef4444')}
        `;
        return { domNodes: [container] };
      }

      // 7b. Render thẻ ca khám chi tiết cho Ngày / 3 Ngày / Tuần (giữ nguyên giao diện cũ)
      const status = arg.event.extendedProps['status'];
      const doctor = arg.event.extendedProps['doctor'] || 'Chưa phân công';

      const startDate = arg.event.start;
      const dateDisplay = startDate ? `${startDate.getDate()}/${startDate.getMonth() + 1}` : '';
      const appDate = arg.event.startStr.split('T')[0];
      const appTime = arg.event.startStr.split('T')[1]?.substring(0, 5) || '00:00';

      let timeDiffHtml = '';
      if (status === 'chua-den') {
        timeDiffHtml = `<span class="time-diff-tag"> | ${this.getTimeStatusDiff(appDate, appTime)}</span>`;
      }

      const container = document.createElement('div');
      container.className = 'fc-event-custom-container';
      container.setAttribute('data-event-id', arg.event.id);
      container.innerHTML = `
        <div class="fc-event-time-row">
          <i class="far fa-clock"></i>
          <span>${arg.timeText}</span>${timeDiffHtml}
        </div>
        <div class="fc-event-title-row" title="${this.escapeAttr(arg.event.title)}">${arg.event.title.replace('\n', ' - ')}</div>
        <div class="doctor-badge-container">
          <div class="doctor-glass-effect">
            <i class="fas fa-user-md doctor-icon"></i>
            <span class="doctor-name-text">${doctor}</span>
          </div>
        </div>
      `;
      return { domNodes: [container] };
    }
  };


  constructor(
    injector: Injector,
    private _router: Router,
    private _appointmentService: AppointmentServiceProxy,
    private _ngZone: NgZone
  ) {
    super(injector);
    console.log(this);
    setInterval(() => {
      const calendarApi = this.calendarComponent.getApi();
      calendarApi?.render();
    }, 60000);
  }

  ngOnDestroy(): void {
    this.stopDragEdgeTracking();
  }
  get calendarEvents() {
    return this.appointments.map(app => ({
      id: app.apP_ID,
      title: `${app.cuS_NAME?.toUpperCase()}\n${app.apP_CONTENT}`,
      start: `${app.apP_DATE}T${app.starT_TIME}:00`,
      // Mặc định mỗi ca khám khoảng 45 phút nếu không có giờ kết thúc
      end: `${app.apP_DATE}T${this.calculateEndTime(app.apP_DATE, app.starT_TIME, app.rangE_TIME)}:00`,
      backgroundColor: this.getStatusColor(app.apP_CONTENT),
      borderColor: this.getStatusColor(app.apP_CONTENT),
      extendedProps: {
        phone: app.cuS_PHONE,
        status: app.apP_CONTENT,
        doctor: app.doC_NAME
      }
    }));
  }
  ngOnInit(): void {
    this.syncInitialViewByViewport();
    this.loadAppointmentsToCalendar();
  }

  @HostListener('window:resize')
  onWindowResize(): void {
    if (!this.isManualViewSelection && this.calendarComponent?.getApi()) {
      const targetView = this.getRecommendedViewForWidth(window.innerWidth);
      if (targetView !== this.currentView) {
        this.currentView = targetView;
        this.calendarComponent.getApi().changeView(targetView);
        this.currentDateTitle = this.calendarComponent.getApi().view?.title || '';
      }
    }
  }

  private getRecommendedViewForWidth(width: number): string {
    if (width < 576) {
      return 'timeGridDay';
    }
    if (width < 992) {
      return 'timeGridThreeDay';
    }
    return 'timeGridWeek';
  }

  private syncInitialViewByViewport(): void {
    if (typeof window !== 'undefined') {
      const recommended = this.getRecommendedViewForWidth(window.innerWidth);
      this.currentView = recommended;
      this.calendarOptions = {
        ...this.calendarOptions,
        initialView: recommended,
      };
    }
  }

  // 2. Logic cho VIEW THƯ VIỆN
  initTippy(event: MouseEvent, appointment: any) {
    const target = event.currentTarget as HTMLElement;
    this.attachTippy(target, appointment);
  }

  // Hàm dùng chung để gắn Menu Tippy
  attachTippy(element: HTMLElement, data: any) {
    tippyDefault(element, {
      content: () => this.createDropdownUI(data),
      allowHTML: true,
      interactive: true,
      trigger: 'click',
      theme: 'light-border',
      placement: 'bottom',
      appendTo: document.body,
      showOnCreate: true
    });
  }

  createDropdownUI(item: any) {
    const container = document.createElement('div');
    container.className = 'quick-status-dropdown-3d'; // Class SCSS đã viết ở các bước trước

    Object.keys(this.statusConfigs).forEach(key => {
      const s = this.statusConfigs[key];
      const btn = document.createElement('button');
      btn.innerHTML = `<i class="fas ${s.icon}" style="color: ${s.color}"></i><span>${s.label}</span>`;
      btn.onclick = () => this.updateStatus(item, key);
      container.appendChild(btn);
    });
    return container;
  }
  getTimeStatusDiff(appDate: string, appTime: string): string {
    const now = new Date();
    const appointmentDate = new Date(`${appDate}T${appTime}:00`);

    // Reset giờ về 00:00 để tính chuẩn số ngày chênh lệch
    const d1 = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const d2 = new Date(appointmentDate.getFullYear(), appointmentDate.getMonth(), appointmentDate.getDate());

    const diffInTime = d2.getTime() - d1.getTime();
    const diffInDays = Math.round(diffInTime / (1000 * 3600 * 24));

    // 1. XỬ LÝ CHO CÁC NGÀY KHÁC (CÒN XA)
    if (diffInDays > 0) {
      return `${diffInDays} ngày tới`;
    } else if (diffInDays < 0) {
      return `Đã qua`;
    }

    // 2. XỬ LÝ RIÊNG CHO NGÀY HÔM NAY (Realtime từng phút)
    const diffInMinutes = Math.floor((appointmentDate.getTime() - now.getTime()) / 60000);
    const absMinutes = Math.abs(diffInMinutes);
    const hours = Math.floor(absMinutes / 60);
    const mins = absMinutes % 60;

    if (diffInMinutes < 0) {
      // TRỄ HẸN
      return absMinutes >= 60 ? `Trễ ${hours}h ${mins}p` : `Trễ ${absMinutes}p`;
    } else {
      // SẮP TỚI TRONG NGÀY
      return diffInMinutes <= 60 ? `${diffInMinutes}p tới` : `${hours}h tới`;
    }
  }
  createQuickStatusMenu(event: any): HTMLElement {
    const container = document.createElement('div');
    container.className = 'quick-status-dropdown-3d';

    // --- PHẦN MỚI: NÚT EDIT CHÍNH ---
    const editAction = document.createElement('div');
    editAction.className = 'edit-action-header';
    editAction.innerHTML = `
      <button class="btn-full-edit">
        <i class="fas fa-edit"></i>
        <span>Chỉnh sửa chi tiết</span>
      </button>
    `;
    editAction.onclick = () => {
      this.closeAllMenus();
      this.openEditModal(event); // Hàm mở modal chỉnh sửa của bạn
    };
    container.appendChild(editAction);

    // Dòng kẻ phân cách
    const divider = document.createElement('div');
    divider.className = 'menu-divider';
    container.appendChild(divider);

    const title = document.createElement('div');
    title.className = 'menu-title';
    title.innerText = 'Đổi nhanh trạng thái';
    container.appendChild(title);

    // --- PHẦN CŨ: 6 TRẠNG THÁI ---
    const statuses = [
      { id: 'chua-den', label: 'Chưa đến', color: '#94a3b8', icon: 'fa-user-clock' },
      { id: 'da-den', label: 'Đã đến', color: '#4f46e5', icon: 'fa-user-check' },
      { id: 'khong-den', label: 'Không đến', color: '#f59e0b', icon: 'fa-user-times' },
      { id: 'done-pay', label: 'Hoàn tất', color: '#10b981', icon: 'fa-file-invoice-dollar' },
      { id: 'da-ve', label: 'Đã về', color: '#6366f1', icon: 'fa-door-open' },
      { id: 'huy', label: 'Hủy lịch', color: '#ef4444', icon: 'fa-trash-alt' }
    ];

    statuses.forEach(s => {
      const btn = document.createElement('div');
      btn.className = 'status-btn-item';
      btn.innerHTML = `
        <div class="status-icon-wrapper" style="background: ${s.color}15">
          <i class="fas ${s.icon}" style="color: ${s.color}"></i>
        </div>
        <div class="status-label">${s.label}</div>
      `;
      btn.onclick = (e) => {
        e.stopPropagation(); // Ngăn chặn sự kiện click lan ra ngoài
        this.updateStatus(event, s.id);
        this.closeAllMenus();
      };
      container.appendChild(btn);
    });

    return container;
  }

  // Hàm xử lý mở Modal
  openEditModal(event: any) {
    if (!this.isGranted('Pages.Medical.Appointment.Update')) {
      return;
    }

    this.createAppointmentModal.show('', event.id ?? event.apP_ID)
  }

  closeAllMenus() {
    const tippyInstances = document.querySelectorAll('[data-tippy-root]');
    tippyInstances.forEach((element: any) => {
      if (element._tippy) {
        element._tippy.hide();
      }
    });

  }

  updateStatus(item: any, statusKey: string) {
    // Nếu là FullCalendar event dùng setProp, nếu là object thường dùng gán trực tiếp
    this.message.confirm(
      'Bạn có chắc chắn muốn cập nhật trạng thái mới lịch hẹn này không?',
      'Xác nhận cập nhật',
      (isConfirmed) => {
        if (isConfirmed) {
          const appIndex = this.appointments.findIndex(a => a.apP_ID == (item.id ?? item.apP_ID));

          if (appIndex > -1) {
            let data = this.appointments[appIndex];
            data.apP_STATUS = statusKey;
            this._appointmentService.mED_APPOINTMENT_Upd(data).subscribe(() => {
              this.notify.success(this.l('Cập nhật trạng thái thành công'));
              const calendarApi = this.calendarComponent.getApi();
              const event = calendarApi.getEventById(data.apP_ID);
              if (item.setProp) {
                item.setProp('backgroundColor', this.statusConfigs[statusKey].color);
                item.setProp('borderColor', this.statusConfigs[statusKey].color);
              } else if (event) {
                // 1. Cập nhật màu sắc mới dựa trên status mới
                event.setProp('backgroundColor', this.statusConfigs[statusKey].color);
                event.setProp('borderColor', this.statusConfigs[statusKey].color);
              } {
                item.status = statusKey;
              }

              this.appointments[appIndex].apP_STATUS = statusKey as any;
              this.appointments[appIndex].iWarn = false;
              if (this.appointments.some(x => x.iWarn == true)) {
                this.checkLateAppointments();
              }
            });
          }
        }
      }
    );

    this.closeAllMenus();
  }
  getStatusLabel(statusId: string): string {
    return this.statusConfigs[statusId]?.label || 'Không xác định';
  }
  getStatusColor(statusId: string): string {
    return this.statusConfigs[statusId]?.color || '#94a3b8'; // Mặc định trả về màu xám nếu không tìm thấy
  }
  // Gọi hàm này trong ngOnInit hoặc sau khi nhận dữ liệu từ API
  loadAppointmentsToCalendar(): void {
    if (!this.currentRangeStart || !this.currentRangeEnd) {
      return;
    }

    this.isLoading = true;
    const input = new MED_APPOINTMENT_RANGE_INPUT();
    input.froM_DATE = this.currentRangeStart;
    input.tO_DATE = this.currentRangeEnd;

    // 1. Chế độ THÁNG -> Gọi API thống kê theo từng ô ngày
    if (this.currentView === 'dayGridMonth') {
      this._appointmentService
        .mED_APPOINTMENT_GetMonthSummary(input)
        .pipe(finalize(() => (this.isLoading = false)))
        .subscribe({
          next: (summaries) => {
            const summaryEvents = (summaries || []).map((s) => ({
              id: `summary-${s.apP_DATE}`,
              start: s.apP_DATE,
              allDay: true,
              editable: false,
              backgroundColor: 'transparent',
              borderColor: 'transparent',
              extendedProps: {
                isSummary: true,
                appDate: s.apP_DATE,
                summary: s
              }
            }));

            this.calendarOptions = {
              ...this.calendarOptions,
              events: summaryEvents
            };
          },
          error: () => this.notify.error('Không thể tải thống kê lịch hẹn theo tháng')
        });
      return;
    }

    // 2. Chế độ NGÀY / 3 NGÀY / TUẦN -> Gọi API chi tiết theo khoảng ngày
    this._appointmentService
      .mED_APPOINTMENT_GetByDateRange(input)
      .pipe(finalize(() => (this.isLoading = false)))
      .subscribe({
        next: (items) => {
          this.appointments = items || [];
          const calendarEvents = this.appointments.map((app) => {
            const isLocked = ['da-den', 'done-pay'].includes(app.apP_STATUS);
            const formattedDate = (app.apP_DATE || '').split('T')[0];
            const startTimeStr = `${formattedDate}T${app.starT_TIME || '08:00'}:00`;
            const endTimeStr = this.calculateEndTime(formattedDate, app.starT_TIME || '08:00', app.rangE_TIME || 30);

            return {
              id: app.apP_ID,
              title: `${(app.cuS_NAME || '').toUpperCase()} - ${app.apP_CONTENT || ''}`,
              start: startTimeStr,
              end: endTimeStr,
              backgroundColor: this.getStatusColor(app.apP_STATUS),
              borderColor: 'transparent',
              editable: !isLocked,
              startEditable: !isLocked,
              durationEditable: !isLocked,
              extendedProps: {
                isSummary: false,
                status: app.apP_STATUS,
                phone: app.cuS_PHONE,
                doctor: app.doC_NAME
              }
            };
          });

          this.calendarOptions = {
            ...this.calendarOptions,
            events: calendarEvents
          };

          setTimeout(() => this.checkLateAppointments(), 500);
        },
        error: () => this.notify.error('Không thể tải danh sách lịch hẹn')
      });
  }
  checkLateAppointments() {
    const now = new Date();

    this.appointments.forEach(app => {
      // Chỉ quét những ca ở trạng thái "Chưa đến"
      if (app.apP_STATUS === 'chua-den') {
        // Tạo mốc thời gian của ca khám (Giả sử app.apP_DATE là "2026-05-13" và app.time là "14:30")
        let formattedDate = '';

        if (app.apP_DATE) {
          const datePart = app.apP_DATE.split(' ')[0];
          const parts = datePart.split('/');

          if (parts.length === 3) {
            const [m, d, y] = parts;
            const mm = (m || '').padStart(2, '0');
            const dd = (d || '').padStart(2, '0');
            // Đảm bảo năm có đủ cấu trúc yyyy
            formattedDate = y && y.length === 4 ? `${y}-${mm}-${dd}` : '';
          }
        }
        const appointmentTime = new Date(`${formattedDate}T${app.starT_TIME}:00`);

        // Tính số phút chênh lệch
        const diffInMinutes = Math.floor((now.getTime() - appointmentTime.getTime()) / 60000);

        // Nếu trễ từ 15 phút trở lên
        if (diffInMinutes >= 15) {
          const title = 'CẢNH BÁO TRỄ HẸN - ' + app.cuS_PHONE
          Swal.fire({
            title: title,
            text: `Bệnh nhân ${app.cuS_NAME} đã trễ ${diffInMinutes} phút! Bạn có muốn xử lý ngay?`,
            icon: 'warning',
            showCancelButton: true,
            confirmButtonText: 'Xử lý ngay',
            cancelButtonText: 'Để sau',
            confirmButtonColor: '#4f46e5',
            // Giữ thông báo không tự đóng nếu cần
          }).then((result) => {
            if (result.isConfirmed) {
              this.focusAndOpenStatusMenu(app);
            }
          });

          app.iWarn = true;
        }
      }
    });
  }
  focusAndOpenStatusMenu(app: any) {
    const calendarApi = this.calendarComponent.getApi();
    const normalizedApp = this.normalizeAppData(app);

    let formattedDate = '';

    if (app.apP_DATE) {
      const datePart = String(app.apP_DATE).split(' ')[0].split('T')[0];
      if (datePart.includes('/')) {
        const parts = datePart.split('/');
        if (parts.length === 3) {
          const [m, d, y] = parts;
          const mm = (m || '').padStart(2, '0');
          const dd = (d || '').padStart(2, '0');
          formattedDate = y && y.length === 4 ? `${y}-${mm}-${dd}` : '';
        }
      } else if (/^\d{4}-\d{2}-\d{2}$/.test(datePart)) {
        formattedDate = datePart;
      }
    }

    // 1. Chuyển đến ngày của ca trễ trước
    if (formattedDate) {
      calendarApi.gotoDate(formattedDate);
    }

    // 2. Đợi lịch render xong ngày mới rồi cuộn đúng vào thẻ sự kiện
    setTimeout(() => {
      const targetTime = app.apP_TIME || app.time;
      if (targetTime) {
        calendarApi.scrollToTime(targetTime.length === 5 ? `${targetTime}:00` : targetTime);
      }

      // 3. Tìm thẻ sự kiện và cuộn cả chiều dọc lẫn chiều ngang tới đúng vị trí
      const eventEl = document.querySelector(`[data-event-id="${app.apP_ID}"]`) as HTMLElement | null;
      if (eventEl) {
        eventEl.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'center' });

        // Highlight thẻ
        eventEl.style.outline = '3px solid #fbbf24';
        setTimeout(() => (eventEl.style.outline = 'none'), 5000);

        // Đợi cuộn mượt hoàn tất rồi mới mở Tippy để popup neo đúng vị trí thẻ
        setTimeout(() => {
          const tippyInstance = (eventEl as any)._tippy;
          if (tippyInstance) {
            tippyInstance.destroy();
          }

          this.bindTippyManually(eventEl, normalizedApp);

          const newTippy = (eventEl as any)._tippy;
          if (newTippy) {
            newTippy.show();
            newTippy.popperInstance?.update();
          }
        }, 380);
      }
    }, 400);
  }

  bindTippyManually(el: HTMLElement, app: any) {
    tippyDefault(el, {
      content: () => this.createQuickStatusMenu(app),
      allowHTML: true,
      interactive: true,
      trigger: 'click',
      theme: 'light-border',
      showOnCreate: true, // Tự động bật menu ngay khi tạo xong
      appendTo: document.body
    });
  }

  calculateEndTime(date: string, time: string, range: number): string {
    // Logic xử lý bên trong giữ nguyên
    const [hour, minute] = time.split(':').map(Number);
    const endDate = new Date(`${date}T${time}:00`);

    // Tăng 45 phút cho ca khám tại Thiên Phúc Dental
    endDate.setMinutes(endDate.getMinutes() + range);

    const h = endDate.getHours().toString().padStart(2, '0');
    const m = endDate.getMinutes().toString().padStart(2, '0');

    return `${date}T${h}:${m}:00`;
  }


  // Xử lý khi đổi giờ (Kéo thả trên lịch)
  handleEventUpdate(info: any) {
    if (info) {
      const newStart = info.event.start;
      const now = new Date();

      const today = new Date().setHours(0, 0, 0, 0);
      const selectedDate = new Date(newStart).setHours(0, 0, 0, 0);
      if (selectedDate < today) {
        // Thông báo lỗi cho người dùng
        this.notify.error(
          'Không được phép chuyển lịch hẹn về quá khứ!',
          'LỖI CẬP NHẬT'
        );

        info.revert();
        return;
      }
      this.message.confirm(
        'Bạn có chắc chắn muốn cập nhật thời gian hẹn mới cho lịch hẹn này không?',
        'Xác nhận cập nhật',
        (isConfirmed) => {
          if (isConfirmed) {
            const index = this.appointments.findIndex(x => x.apP_ID == info.event.id);
            if (index > -1) {
              const newStart = new Date(info.event.start).toLocaleString('sv-SE').replace(' ', 'T');
              const newEnd = new Date(info.event.end).toLocaleString('sv-SE').replace(' ', 'T');

              const datePart = newStart.split('T')[0];
              const startTimePart = newStart.split('T')[1].substring(0, 5);
              const endTimePart = newEnd ? newEnd.split('T')[1].substring(0, 5) : '';

              const [startH, startM] = startTimePart.split(':').map(Number);
              const [endH, endM] = endTimePart.split(':').map(Number);

              const totalStartMinutes = (startH * 60) + startM;
              const totalEndMinutes = (endH * 60) + endM;

              const durationInMinutes = totalEndMinutes - totalStartMinutes;


              // 4. Gán giá trị mới vào mảng appointments
              this.appointments[index].apP_DATE = datePart;
              this.appointments[index].starT_TIME = startTimePart;
              this.appointments[index].rangE_TIME = durationInMinutes;

              const data = this.appointments[index];
              this._appointmentService.mED_APPOINTMENT_Upd(data).subscribe((response) => {
                if (response.result == '0') {
                  this.notify.success(this.l('Thay đổi thời gian hẹn thành công'));

                }
                else {
                  this.notify.error(this.l('Cập Nhật Thất Bại! ') + ': ' + response.errorDesc);
                  info.revert();
                }
              });


            } else {
              this.notify.error("Không tìm thấy ca khám trong danh sách local để cập nhật!");
              info.revert();
            }
          }
          else {
            info.revert();
          }
        }
      );

    }
  }
  changeView(viewType: string) {
    this.isManualViewSelection = true;
    this.currentView = viewType;
    const calendarApi = this.calendarComponent.getApi();
    calendarApi.changeView(viewType);
    this.currentDateTitle = calendarApi.view?.title || '';
    setTimeout(() => {
      this.loadAppointmentsToCalendar();
    }, 100);
  }

  zoomIn(): void {
    this.setCalendarZoom(this.calendarZoom + 0.25);
  }

  zoomOut(): void {
    this.setCalendarZoom(this.calendarZoom - 0.25);
  }

  resetZoom(): void {
    this.setCalendarZoom(1);
  }

  setCalendarZoom(nextZoom: number): void {
    const clamped = Math.min(this.maxZoom, Math.max(this.minZoom, Math.round(nextZoom * 100) / 100));
    this.calendarZoom = clamped;
    setTimeout(() => {
      this.calendarComponent?.getApi()?.updateSize();
    }, 60);
  }

  onCalendarWheel(event: WheelEvent): void {
    if (event.ctrlKey || event.metaKey) {
      event.preventDefault();
      const delta = event.deltaY < 0 ? 0.15 : -0.15;
      this.setCalendarZoom(this.calendarZoom + delta);
    }
  }

  onCalendarTouchStart(event: TouchEvent): void {
    if (event.touches.length === 2) {
      this.pinchStartDistance = this.getTouchDistance(event.touches);
      this.pinchStartZoom = this.calendarZoom;
    }
  }

  onCalendarTouchMove(event: TouchEvent): void {
    if (event.touches.length === 2 && this.pinchStartDistance) {
      event.preventDefault();
      const currentDist = this.getTouchDistance(event.touches);
      const scale = currentDist / this.pinchStartDistance;
      this.setCalendarZoom(this.pinchStartZoom * scale);
    }
  }

  onCalendarTouchEnd(event: TouchEvent): void {
    if (event.touches.length < 2) {
      this.pinchStartDistance = null;
    }
  }

  private getTouchDistance(touches: TouchList): number {
    const dx = touches[0].clientX - touches[1].clientX;
    const dy = touches[0].clientY - touches[1].clientY;
    return Math.hypot(dx, dy);
  }

  // =================================================================
  // DRAG-TO-EDGE AUTO PAGING (HOLD 5S TO PREV / NEXT ON DESKTOP & MOBILE)
  // =================================================================
  private startDragEdgeTracking(): void {
    this.stopDragEdgeTracking();
    this.isDraggingEvent = true;
    this.activeDragEdge = null;
    this.edgeHoldProgress = 0;
    this.edgeCountdownSeconds = 3;

    window.addEventListener('pointermove', this.boundPointerMove, { passive: true });
    window.addEventListener('mousemove', this.boundPointerMove, { passive: true });
    window.addEventListener('touchmove', this.boundPointerMove, { passive: true });
    window.addEventListener('pointerup', this.boundPointerEnd, { passive: true });
    window.addEventListener('touchend', this.boundPointerEnd, { passive: true });
    window.addEventListener('touchcancel', this.boundPointerEnd, { passive: true });

    this.edgeTickTimer = setInterval(() => {
      if (!this.isDraggingEvent || !this.activeDragEdge) {
        return;
      }
      const elapsed = Date.now() - this.edgeHoldStartedAt;
      const pct = Math.min(100, (elapsed / this.edgeHoldDurationMs) * 100);
      const remainSec = Math.max(1, Math.ceil((this.edgeHoldDurationMs - elapsed) / 1000));

      this._ngZone.run(() => {
        this.edgeHoldProgress = pct;
        this.edgeCountdownSeconds = remainSec;

        if (elapsed >= this.edgeHoldDurationMs) {
          const dir = this.activeDragEdge;
          if (dir === 'prev') {
            this.goPrev();
          } else if (dir === 'next') {
            this.goNext();
          }
          this.edgeJustTriggered = dir;
          setTimeout(() => {
            if (this.edgeJustTriggered === dir) {
              this.edgeJustTriggered = null;
            }
          }, 550);

          // Nếu người dùng vẫn giữ thẻ ở mép, tự động reset đếm 3s cho lần chuyển tiếp theo
          this.edgeHoldStartedAt = Date.now();
          this.edgeHoldProgress = 0;
          this.edgeCountdownSeconds = 3;
        }
      });
    }, 50);
  }

  private stopDragEdgeTracking(): void {
    this.isDraggingEvent = false;
    this.activeDragEdge = null;
    this.edgeHoldProgress = 0;
    this.edgeCountdownSeconds = 3;
    this.edgeJustTriggered = null;

    if (this.edgeTickTimer) {
      clearInterval(this.edgeTickTimer);
      this.edgeTickTimer = null;
    }

    if (typeof window !== 'undefined') {
      window.removeEventListener('pointermove', this.boundPointerMove);
      window.removeEventListener('mousemove', this.boundPointerMove);
      window.removeEventListener('touchmove', this.boundPointerMove);
      window.removeEventListener('pointerup', this.boundPointerEnd);
      window.removeEventListener('touchend', this.boundPointerEnd);
      window.removeEventListener('touchcancel', this.boundPointerEnd);
    }
  }

  private onGlobalDragMove(event: PointerEvent | MouseEvent | TouchEvent): void {
    if (!this.isDraggingEvent) {
      return;
    }
    const viewport = this.calendarViewportRef?.nativeElement;
    if (!viewport) {
      return;
    }

    let clientX: number | null = null;
    if ('touches' in event && event.touches.length > 0) {
      clientX = event.touches[0].clientX;
    } else if ('clientX' in event) {
      clientX = event.clientX;
    }
    if (clientX === null) {
      return;
    }

    const rect = viewport.getBoundingClientRect();
    const edgeThreshold = window.innerWidth < 768 ? 56 : 84;
    let nextEdge: 'prev' | 'next' | null = null;

    if (clientX <= rect.left + edgeThreshold) {
      nextEdge = 'prev';
    } else if (clientX >= rect.right - edgeThreshold) {
      nextEdge = 'next';
    }

    if (nextEdge !== this.activeDragEdge) {
      this._ngZone.run(() => {
        this.activeDragEdge = nextEdge;
        this.edgeHoldStartedAt = Date.now();
        this.edgeHoldProgress = 0;
        this.edgeCountdownSeconds = 3;
      });
    }
  }
  goToday() {
    this.calendarComponent.getApi().today();
  }

  goPrev() {
    this.calendarComponent.getApi().prev();
  }

  goNext() {
    this.calendarComponent.getApi().next();
  }
  openAddModal(): void {
    if (!this.isGranted('Pages.Medical.Appointment.Create')) {
      return;
    }
    this.createAppointmentModal.show('', '');
  }
  handleEventDrop(info: any) {
    console.log('Đã thả cuộc hẹn tại:', info.event.start);
  }

  handleEventResize(info: any) {
    console.log('Đã đổi thời lượng cuộc hẹn');
  }
  private normalizeAppData(app: any) {
    return {
      ...app,
      // Ưu tiên lấy từ JSON thô (doC_ID), nếu không có thì lấy từ extendedProps (doc_id)
      doC_ID: app.doC_ID || app.apP_DOC_ID || (app.extendedProps ? app.extendedProps.doc_id : null),
      apP_ID: app.apP_ID || app.id,
      cuS_NAME: app.cuS_NAME || app.title?.split(' - ')[0],
      apP_STATUS: app.apP_STATUS || (app.extendedProps ? app.extendedProps.status : null)
    };
  }
  private formatDateIso(date: Date): string {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  private escapeAttr(value?: string): string {
    return (value || '')
      .replace(/&/g, '&amp;')
      .replace(/"/g, '&quot;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }
  private renderMonthStatRow(label: string, count: number, names: string, color: string): string {
    if (!count) return '';
    return `
    <div class="tp-month-stat-row"
         data-title="${label}"
         data-count="${count || 0}"
         data-names="${this.escapeAttr(names)}">
      <span class="stat-dot" style="background:${color}"></span>
      <span class="stat-label">${label}</span>
      <span class="stat-count" style="color:${color}">${count || 0}</span>
    </div>
  `;
  }
  private buildMonthTooltipHtml(title: string, count: string, namesRaw: string): string {
    const names = (namesRaw || '')
      .split('\n')
      .map(x => x.trim())
      .filter(Boolean);

    const listHtml = names.length
      ? names.map(name => `<li class="tp-tt-item">${name}</li>`).join('')
      : `<li class="tp-tt-empty">Không có bệnh nhân</li>`;

    return `
    <div class="tp-month-tooltip">
      <div class="tp-tt-header">
        <span>${title}</span>
        <span class="tp-tt-badge">${count} ca</span>
      </div>
      <ul class="tp-tt-list">${listHtml}</ul>
    </div>
  `;
  }
}


