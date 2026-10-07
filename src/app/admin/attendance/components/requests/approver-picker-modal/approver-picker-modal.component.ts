import { Component, EventEmitter, Input, OnInit, Output, ViewChild } from '@angular/core';
import { ModalDirective } from 'ngx-bootstrap/modal';
import { ApproverDto } from '../../dto/request.dto';
import { RequestService } from '../../request.service';

@Component({
  selector: 'approver-picker-modal',
  templateUrl: './approver-picker-modal.component.html',
  styleUrls: ['./approver-picker-modal.component.scss']
})
export class ApproverPickerModalComponent implements OnInit {
  @ViewChild('approverModal', { static: true }) modal: ModalDirective;
  @Output() onSelected = new EventEmitter<ApproverDto>();

  @Input() excludeEmpId: string = '';

  approverList: ApproverDto[] = [];
  keyword = '';
  isLoading = false;
  private _searchTimer: any;

  constructor(private requestService: RequestService) {}

  ngOnInit(): void {}

  // ═══════════════════════════════════════════════════════════
  // SHOW
  // ═══════════════════════════════════════════════════════════
  show(): void {
    this.keyword = '';
    this.loadApprovers();
    this.modal.show();
  }

  // ═══════════════════════════════════════════════════════════
  // LOAD
  // ═══════════════════════════════════════════════════════════
  loadApprovers(): void {
    this.isLoading = true;
    this.requestService.getApprovers(this.excludeEmpId, this.keyword).subscribe({
      next: (data) => {
        this.approverList = data || [];
        this.isLoading = false;
      },
      error: () => {
        abp.notify.error('Không thể tải danh sách người duyệt.');
        this.isLoading = false;
      }
    });
  }

  // ═══════════════════════════════════════════════════════════
  // SEARCH — debounce 300ms
  // ═══════════════════════════════════════════════════════════
  onSearchInput(): void {
    if (this._searchTimer) clearTimeout(this._searchTimer);
    this._searchTimer = setTimeout(() => this.loadApprovers(), 300);
  }

  // ═══════════════════════════════════════════════════════════
  // SELECT
  // ═══════════════════════════════════════════════════════════
  select(approver: ApproverDto): void {
    this.onSelected.emit(approver);
    this.modal.hide();
  }

  // ═══════════════════════════════════════════════════════════
  // HELPERS
  // ═══════════════════════════════════════════════════════════
  getInitials(name: string): string {
    if (!name) return '?';
    const tokens = name.trim().split(/\s+/);
    if (tokens.length === 1) return tokens[0][0].toUpperCase();
    return (tokens[0][0] + tokens[tokens.length - 1][0]).toUpperCase();
  }
}