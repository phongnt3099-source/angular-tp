import { Component, OnInit } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';

interface CalendarDay {
  date: number;
  month: number;
  year: number;
  isCurrentMonth: boolean;
  isToday?: boolean;
  isWeekend: boolean;
  status: 'normal' | 'missing' | 'leave' | 'business' | 'off' | 'late';
  checkIn?: string;
  checkOut?: string;
  leaveType?: string;
  statusDotClass: string;
  tagText?: string;
  tagClass?: string;
}

@Component({
  selector: 'app-attendance-calendar',
  templateUrl: './attendance-calendar.component.html',
  styleUrls: ['./attendance-calendar.component.scss']
})
export class AttendanceCalendarComponent implements OnInit {
  currentMonth: number = 9;
  currentYear: number = 2026;
  remainingLeave: number = 8;
  actualWorkDays: number = 18.5;

  calendarDays: CalendarDay[] = [];
  isModalOpen: boolean = false;
  modalTitle: string = 'Tạo đơn mới';
  requestForm!: FormGroup;

  constructor(private fb: FormBuilder) {}

  ngOnInit(): void {
    this.initForm();
    this.generateCalendar();
  }

  initForm(): void {
    this.requestForm = this.fb.group({
      type: ['leave', Validators.required],
      startDate: ['', Validators.required],
      endDate: ['', Validators.required],
      reason: ['', Validators.required]
    });
  }

  generateCalendar(): void {
    this.calendarDays = [];

    // Padding tháng trước
    for (let i = 31; i >= 30; i--) {
      this.calendarDays.push({
        date: i, month: 8, year: 2026,
        isCurrentMonth: false, isWeekend: false, status: 'off',
        statusDotClass: 'bg-gray'
      });
    }

    // Dữ liệu mẫu tháng 9/2026
    const sampleData: { [key: number]: Partial<CalendarDay> } = {
      1: { status: 'normal', checkIn: '08:00', checkOut: '17:30', statusDotClass: 'bg-green', tagText: 'Đủ công', tagClass: 'tag-green' },
      2: { status: 'missing', statusDotClass: 'bg-red' },
      3: { status: 'leave', leaveType: 'Phép năm', statusDotClass: 'bg-blue', tagText: 'Đã duyệt', tagClass: 'tag-blue' },
      4: { status: 'business', statusDotClass: 'bg-purple', tagText: 'Đã duyệt', tagClass: 'tag-purple' },
      5: { status: 'late', checkIn: '09:15', checkOut: '17:30', statusDotClass: 'bg-green', tagText: 'Đi trễ', tagClass: 'tag-green' },
    };

    for (let d = 1; d <= 30; d++) {
      const isSun = (d % 7 === 0);
      const isSat = ((d + 1) % 7 === 0);
      const isToday = (d === 23); // Giả lập ngày 23 là hôm nay
      const existing = sampleData[d] || {
        status: 'normal',
        checkIn: '08:00',
        checkOut: '17:30',
        statusDotClass: 'bg-green',
        tagText: 'Đủ công',
        tagClass: 'tag-green'
      };

      this.calendarDays.push({
        date: d,
        month: 9,
        year: 2026,
        isCurrentMonth: true,
        isToday: isToday,
        isWeekend: isSun || isSat,
        ...existing
      } as CalendarDay);
    }
  }

  changeMonth(direction: number): void {
    this.currentMonth += direction;
    if (this.currentMonth > 12) { this.currentMonth = 1; this.currentYear++; }
    else if (this.currentMonth < 1) { this.currentMonth = 12; this.currentYear--; }
    this.generateCalendar();
  }

  goToToday(): void {
    this.currentMonth = 9;
    this.currentYear = 2026;
    this.generateCalendar();
  }

  selectDay(day: CalendarDay): void {
    if (!day.isCurrentMonth) return;
  }

  openCreateRequestModal(): void {
    this.modalTitle = 'Tạo đơn nghỉ phép / công tác';
    this.requestForm.patchValue({ type: 'leave', reason: '' });
    this.isModalOpen = true;
  }

  openResolveModal(day: CalendarDay): void {
    this.modalTitle = `Giải trình thiếu chấm công ngày ${day.date}/${this.currentMonth}/${this.currentYear}`;
    this.requestForm.patchValue({
      type: 'missing',
      startDate: `${this.currentYear}-${String(this.currentMonth).padStart(2, '0')}-${String(day.date).padStart(2, '0')}`,
      endDate: `${this.currentYear}-${String(this.currentMonth).padStart(2, '0')}-${String(day.date).padStart(2, '0')}`,
      reason: 'Do quên chấm công khi ra về lúc...'
    });
    this.isModalOpen = true;
  }

  closeModal(): void {
    this.isModalOpen = false;
  }

  submitRequest(): void {
    if (this.requestForm.valid) {
      alert('Gửi đơn thành công!');
      this.closeModal();
    }
  }
}