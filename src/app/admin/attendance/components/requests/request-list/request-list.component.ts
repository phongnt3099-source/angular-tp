import { Component, Injector, OnInit, ViewChild } from '@angular/core';
import { AppComponentBase } from '@shared/common/app-component-base';
import { appModuleAnimation } from '@shared/animations/routerTransition';
import { RequestService } from '../request.service';
import {
  RequestDto,
  RequestStatus,
  REQUEST_TYPE_LABELS,
  REQUEST_STATUS_LABELS
} from '../dto/request.dto';
import { RequestCreateModalComponent } from '../request-create-modal/request-create-modal.component';

@Component({
  selector: 'app-request-list',
  templateUrl: './request-list.component.html',
  styleUrls: ['./request-list.component.scss'],
  animations: [appModuleAnimation()]
})
export class RequestListComponent extends AppComponentBase implements OnInit {
  @ViewChild('createModal', { static: true })
  createModal: RequestCreateModalComponent;

  // ═══════════════════════════════════════════════════════════
  // STATE
  // ═══════════════════════════════════════════════════════════
  requests: RequestDto[] = [];
  isLoading = false;
  filterStatus = '';

  currentEmpId = '';

  // ═══════════════════════════════════════════════════════════
  // LABELS
  // ═══════════════════════════════════════════════════════════
  requestTypeLabels = REQUEST_TYPE_LABELS;
  requestStatusLabels = REQUEST_STATUS_LABELS;

  // Filter options cho dropdown
  statusOptions = [
    { value: '', label: 'Tất cả' },
    { value: 'PENDING', label: 'Chờ duyệt' },
    { value: 'APPROVED', label: 'Đã duyệt' },
    { value: 'REJECTED', label: 'Từ chối' },
    { value: 'CANCELLED', label: 'Đã hủy' }
  ];

  constructor(
    injector: Injector,
    private requestService: RequestService
  ) {
    super(injector);
  }

  // ═══════════════════════════════════════════════════════════
  // INIT
  // ═══════════════════════════════════════════════════════════
  ngOnInit(): void {
    // Lấy EMP_ID của user đang đăng nhập
    this.currentEmpId = this.appSession.user?.userName || '';
    this.loadRequests();
  }

  // ═══════════════════════════════════════════════════════════
  // LOAD DATA
  // ═══════════════════════════════════════════════════════════
  loadRequests(): void {
    if (!this.currentEmpId) {
      this.notify.warn('Không xác định được nhân viên.');
      return;
    }

    this.isLoading = true;
    this.requestService.getMyRequests(this.currentEmpId, this.filterStatus).subscribe({
      next: (data) => {
        this.requests = data || [];
        this.isLoading = false;
      },
      error: (err) => {
        console.error('Load requests error:', err);
        this.isLoading = false;
        this.notify.error('Không thể tải danh sách đơn.');
      }
    });
  }

  // ═══════════════════════════════════════════════════════════
  // FILTER
  // ═══════════════════════════════════════════════════════════
  onFilterChange(): void {
    this.loadRequests();
  }

  // ═══════════════════════════════════════════════════════════
  // CREATE MODAL
  // ═══════════════════════════════════════════════════════════
  openCreateModal(): void {
    this.createModal.currentEmpId = this.currentEmpId;
    this.createModal.show();
  }

  onCreateSuccess(): void {
    this.loadRequests();
  }

  // ═══════════════════════════════════════════════════════════
  // CANCEL REQUEST
  // ═══════════════════════════════════════════════════════════
  cancelRequest(req: RequestDto): void {
    this.message.confirm(
      `Bạn có chắc muốn hủy đơn ${this.getRequestTypeLabel(req.REQUEST_TYPE)} này?`,
      'Xác nhận hủy đơn',
      (confirmed: boolean) => {
        if (!confirmed) return;

        this.requestService.cancel(req.REQUEST_ID, this.currentEmpId).subscribe({
          next: (res) => {
            if (res.Result === '1') {
              this.notify.success('Đã hủy đơn thành công.');
              this.loadRequests();
            } else {
              this.notify.error(res.ErrorDesc || 'Không thể hủy đơn.');
            }
          },
          error: (err) => {
            console.error('Cancel error:', err);
            this.notify.error('Lỗi kết nối. Vui lòng thử lại.');
          }
        });
      }
    );
  }

  // ═══════════════════════════════════════════════════════════
  // HELPERS — UI
  // ═══════════════════════════════════════════════════════════
  
  getRequestTypeLabel(type: string): string {
    return this.requestTypeLabels[type] || type;
  }

  getStatusLabel(status: string): string {
    return this.requestStatusLabels[status] || status;
  }

  getStatusClass(status: string): string {
    switch (status) {
      case 'PENDING':   return 'status-pending';
      case 'APPROVED':  return 'status-approved';
      case 'REJECTED':  return 'status-rejected';
      case 'CANCELLED': return 'status-cancelled';
      default:          return 'status-default';
    }
  }

  getStatusIcon(status: string): string {
    switch (status) {
      case 'PENDING':   return 'fa-clock';
      case 'APPROVED':  return 'fa-check-circle';
      case 'REJECTED':  return 'fa-times-circle';
      case 'CANCELLED': return 'fa-ban';
      default:          return 'fa-question-circle';
    }
  }

  getInitials(name: string): string {
    if (!name) return '?';
    const tokens = name.trim().split(/\s+/);
    if (tokens.length === 1) return tokens[0][0].toUpperCase();
    return (tokens[0][0] + tokens[tokens.length - 1][0]).toUpperCase();
  }

  formatDate(dateStr: string): string {
    if (!dateStr) return '—';
    const d = new Date(dateStr);
    const day = String(d.getDate()).padStart(2, '0');
    const month = String(d.getMonth() + 1).padStart(2, '0');
    return `${day}/${month}/${d.getFullYear()}`;
  }

  formatDateTime(dateStr: string): string {
    if (!dateStr) return '—';
    const d = new Date(dateStr);
    const day = String(d.getDate()).padStart(2, '0');
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const hour = String(d.getHours()).padStart(2, '0');
    const min = String(d.getMinutes()).padStart(2, '0');
    return `${day}/${month} ${hour}:${min}`;
  }

  formatTimeRange(req: RequestDto): string {
    if (req.FROM_DATE && req.TO_DATE) {
      if (req.FROM_DATE === req.TO_DATE) {
        return this.formatDate(req.FROM_DATE);
      }
      return `${this.formatDate(req.FROM_DATE)} → ${this.formatDate(req.TO_DATE)}`;
    }
    if (req.FIX_DATE) {
      return this.formatDate(req.FIX_DATE);
    }
    return '—';
  }

  formatHoursPending(hours: number): string {
    if (!hours && hours !== 0) return '';
    if (hours < 1) return 'Vừa xong';
    if (hours < 24) return `${hours} giờ trước`;
    const days = Math.floor(hours / 24);
    return `${days} ngày trước`;
  }

  // ═══════════════════════════════════════════════════════════
  // STATS
  // ═══════════════════════════════════════════════════════════
  getPendingCount(): number {
    return this.requests.filter(r => r.STATUS === 'PENDING').length;
  }

  getApprovedCount(): number {
    return this.requests.filter(r => r.STATUS === 'APPROVED').length;
  }

  getRejectedCount(): number {
    return this.requests.filter(r => r.STATUS === 'REJECTED').length;
  }

  getCancelledCount(): number {
    return this.requests.filter(r => r.STATUS === 'CANCELLED').length;
  }

  // ═══════════════════════════════════════════════════════════
  // TRACK BY
  // ═══════════════════════════════════════════════════════════
  trackByRequestId(index: number, item: RequestDto): number {
    return item.REQUEST_ID;
  }
}