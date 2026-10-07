import { Component, EventEmitter, Input, OnInit, Output, ViewChild } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { ModalDirective } from 'ngx-bootstrap/modal';
import { ApproverDto, CreateRequestInput, REQUEST_TYPE_LABELS } from '../../dto/request.dto';
import { RequestService } from '../../request.service';

@Component({
  selector: 'request-create-modal',
  templateUrl: './request-create-modal.component.html',
  styleUrls: ['./request-create-modal.component.scss']
})
export class RequestCreateModalComponent implements OnInit {
  @ViewChild('createModal', { static: true }) modal: ModalDirective;
  @ViewChild('approverPicker') approverPicker: any;   // ← ApproverPickerModalComponent

  @Output() onCreated = new EventEmitter<void>();

  @Input() currentEmpId: string = '';

  requestForm!: FormGroup;
  selectedApprover?: ApproverDto;
  isSubmitting = false;

  requestTypeLabels = REQUEST_TYPE_LABELS;

  constructor(
    private fb: FormBuilder,
    private requestService: RequestService
  ) {}

  ngOnInit(): void {
    this.initForm();
  }

  // ═══════════════════════════════════════════════════════════
  // INIT FORM
  // ═══════════════════════════════════════════════════════════
  private initForm(): void {
    this.requestForm = this.fb.group({
      REQUEST_TYPE: ['LEAVE_ANNUAL', Validators.required],
      FROM_DATE: [null],
      TO_DATE: [null],
      FROM_TIME: [null],
      TO_TIME: [null],
      FIX_DATE: [null],
      FIX_CHECK_IN: [null],
      FIX_CHECK_OUT: [null],
      REASON: ['', Validators.required],
      ATTACHMENT_URL: [null]
    });
  }

  // ═══════════════════════════════════════════════════════════
  // SHOW
  // ═══════════════════════════════════════════════════════════
  show(prefill?: Partial<CreateRequestInput>): void {
    this.selectedApprover = undefined;
    this.requestForm.reset({
      REQUEST_TYPE: 'LEAVE_ANNUAL',
      REASON: ''
    });

    if (prefill) {
      this.requestForm.patchValue(prefill);
    }

    this.modal.show();
  }

  // ═══════════════════════════════════════════════════════════
  // APPROVER PICKER
  // ═══════════════════════════════════════════════════════════
  openApproverPicker(): void {
    if (!this.approverPicker) return;
    this.approverPicker.excludeEmpId = this.currentEmpId;
    this.approverPicker.show();
  }

  onApproverSelected(approver: ApproverDto): void {
    this.selectedApprover = approver;
  }

  clearApprover(): void {
    this.selectedApprover = undefined;
  }

  // ═══════════════════════════════════════════════════════════
  // SUBMIT
  // ═══════════════════════════════════════════════════════════
  submit(): void {
    if (!this.requestForm.valid) {
      abp.notify.warn('Vui lòng điền đầy đủ thông tin.');
      return;
    }

    if (!this.selectedApprover) {
      abp.notify.warn('Vui lòng chọn người duyệt.');
      return;
    }

    const form = this.requestForm.value;

    const input: CreateRequestInput = {
      EMP_ID: this.currentEmpId,
      REQUEST_TYPE: form.REQUEST_TYPE,
      APPROVER_ID: this.selectedApprover.EMP_ID,
      FROM_DATE: form.FROM_DATE,
      TO_DATE: form.TO_DATE,
      FROM_TIME: form.FROM_TIME,
      TO_TIME: form.TO_TIME,
      FIX_DATE: form.FIX_DATE,
      FIX_CHECK_IN: form.FIX_CHECK_IN,
      FIX_CHECK_OUT: form.FIX_CHECK_OUT,
      REASON: form.REASON,
      ATTACHMENT_URL: form.ATTACHMENT_URL
    };

    this.isSubmitting = true;
    this.requestService.create(input).subscribe({
      next: (res) => {
        this.isSubmitting = false;
        if (res.Result === '1') {
          abp.notify.success('Gửi đơn thành công. Đang chờ duyệt.');
          this.onCreated.emit();
          this.modal.hide();
        } else {
          abp.notify.error(res.ErrorDesc || 'Không thể gửi đơn.');
        }
      },
      error: (err) => {
        this.isSubmitting = false;
        abp.notify.error(err.error?.error?.message || 'Lỗi kết nối.');
      }
    });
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

  get isLeaveType(): boolean {
    const type = this.requestForm?.get('REQUEST_TYPE')?.value;
    return type === 'LEAVE_ANNUAL' || type === 'LEAVE_SICK' || type === 'LEAVE_UNPAID';
  }

  get isBusinessType(): boolean {
    return this.requestForm?.get('REQUEST_TYPE')?.value === 'BUSINESS_TRIP';
  }

  get isFixType(): boolean {
    return this.requestForm?.get('REQUEST_TYPE')?.value === 'ATTENDANCE_FIX';
  }
}