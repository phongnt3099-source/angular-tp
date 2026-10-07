import { Component, Injector, OnInit, ViewChild } from '@angular/core';
import { AppComponentBase } from '@shared/common/app-component-base';
import { appModuleAnimation } from '@shared/animations/routerTransition';
import { RequestService } from '../request.service';
import {
  RequestDto,
  REQUEST_TYPE_LABELS,
  REQUEST_STATUS_LABELS
} from '../dto/request.dto';

@Component({
  selector: 'app-request-approval',
  templateUrl: './request-approval.component.html',
  styleUrls: ['./request-approval.component.scss'],
  animations: [appModuleAnimation()]
})
export class RequestApprovalComponent extends AppComponentBase implements OnInit {

  // ═══════════════════════════════════════════════════════════
  // STATE
  // ═══════════════════════════════════════════════════════════
  pendingRequests: RequestDto[] = [];
  isLoading = false;

  // Thông tin user đang đăng nhập (người duyệt)
  currentApproverId = '';

  // ═══════════════════════════════════════════════════════════
  // MODAL STATE — Duyệt / Từ chối
  // ═══════════════════════════════════════════════════════════
  isRejectModalOpen = false;
  rejectReason = '';
  selectedRequest?: RequestDto;
  isSubmitting = false;

  // Modal chi tiết
  isDetailModalOpen = false;

  // ═══════════════════════════════════════════════════════════
  // LABELS
  // ═══════════════════════════════════════════════════════════
  requestTypeLabels = REQUEST_TYPE_LABELS;
  requestStatusLabels = REQUEST_STATUS_LABELS;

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
    this.currentApproverId = this.appSession.user?.userName || '';
    this.loadPendingRequests();
  }

  // ═══════════════════════════════════════════════════════════
  // LOAD DATA
  // ═══════════════════════════════════════════════════════════
  loadPendingRequests(): void {
    if (!this.currentApproverId) {
      this.notify.warn('Không xác định được người duyệt.');
      return;
    }

    this.isLoading = true;
    this.requestService.getPendingForMe(this.currentApproverId).subscribe({
      next: (data) => {
        this.pendingRequests = data || [];
        this.isLoading = false;
      },
      error: (err) => {
        console.error('Load pending error:', err);
        this.isLoading = false;
        this.notify.error('Không thể tải danh sách đơn.');
      }
    });
  }

  // ═══════════════════════════════════════════════════════════
  // APPROVE
  // ═══════════════════════════════════════════════════════════
  approveRequest(req: RequestDto): void {
    this.message.confirm(
      `Bạn có chắc muốn <b>DUYỆT</b> đơn <b>${this.getRequestTypeLabel(req.REQUEST_TYPE)}</b> của <b>${req.EMP_NAME}</b>?`,
      'Xác nhận duyệt đơn',
      (confirmed: boolean) => {
        if (!confirmed) return;

        this.isSubmitting = true;
        this.requestService.approve(req.REQUEST_ID, this.currentApproverId).subscribe({
          next: (res) => {
            this.isSubmitting = false;
            if (res.Result === '1') {
              this.notify.success('Đã duyệt đơn thành công.');
              this.loadPendingRequests();
            } else {
              this.notify.error(res.ErrorDesc || 'Không thể duyệt đơn.');
            }
          },
          error: (err) => {
            this.isSubmitting = false;
            console.error('Approve error:', err);
            this.notify.error('Lỗi kết nối. Vui lòng thử lại.');
          }
        });
      },
      { isHtml: true }
    );
  }

  // ═══════════════════════════════════════════════════════════
  // REJECT — Mở modal nhập lý do
  // ═══════════════════════════════════════════════════════════
  openRejectModal(req: RequestDto): void {
    this.selectedRequest = req;
    this.rejectReason = '';
    this.isRejectModalOpen = true;
  }

  closeRejectModal(): void {
    this.isRejectModalOpen = false;
    this.rejectReason = '';
    this.selectedRequest = undefined;
  }

  confirmReject(): void {
    if (!this.rejectReason || !this.rejectReason.trim()) {
      this.notify.warn('Vui lòng nhập lý do từ chối.');
      return;
    }

    if (!this.selectedRequest) return;

    this.isSubmitting = true;
    this.requestService.reject(
      this.selectedRequest.REQUEST_ID,
      this.currentApproverId,
      this.rejectReason.trim()
    ).subscribe({
      next: (res) => {
        this.isSubmitting = false;
        if (res.Result === '1') {
          this.notify.success('Đã từ chối đơn.');
          this.closeRejectModal();
          this.loadPendingRequests();
        } else {
          this.notify.error(res.ErrorDesc || 'Không thể từ chối đơn.');
        }
      },
      error: (err) => {
        this.isSubmitting = false;
        console.error('Reject error:', err);
        this.notify.error('Lỗi kết nối. Vui lòng thử lại.');
      }
    });
  }

  // ═══════════════════════════════════════════════════════════
  // DETAIL MODAL
  // ═══════════════════════════════════════════════════════════
  openDetailModal(req: RequestDto): void {
    this.selectedRequest = req;
    this.isDetailModalOpen = true;
  }

  closeDetailModal(): void {
    this.isDetailModalOpen = false;
    this.selectedRequest = undefined;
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

  getRequestTypeIcon(type: string): string {
    switch (type) {
      case 'LEAVE_ANNUAL':   return 'fa-umbrella-beach';
      case 'LEAVE_SICK':     return 'fa-notes-medical';
      case 'LEAVE_UNPAID':   return 'fa-user-clock';
      case 'BUSINESS_TRIP':  return 'fa-briefcase';
      case 'ATTENDANCE_FIX': return 'fa-clock-rotate-left';
      case 'LATE_EXPLAIN':   return 'fa-hourglass-half';
      default:               return 'fa-file-lines';
    }
  }

  getRequestTypeClass(type: string): string {
    switch (type) {
      case 'LEAVE_ANNUAL':   return 'type-annual';
      case 'LEAVE_SICK':     return 'type-sick';
      case 'LEAVE_UNPAID':   return 'type-unpaid';
      case 'BUSINESS_TRIP':  return 'type-business';
      case 'ATTENDANCE_FIX': return 'type-fix';
      case 'LATE_EXPLAIN':   return 'type-late';
      default:               return 'type-default';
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

  getUrgencyClass(hours: number): string {
    if (hours === null || hours === undefined) return '';
    if (hours >= 48) return 'urgency-high';
    if (hours >= 24) return 'urgency-medium';
    return 'urgency-low';
  }

  // ═══════════════════════════════════════════════════════════
  // TRACK BY
  // ═══════════════════════════════════════════════════════════
  trackByRequestId(index: number, item: RequestDto): number {
    return item.REQUEST_ID;
  }
}