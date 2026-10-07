/* eslint-disable no-trailing-spaces */
/* eslint-disable curly */
import { Component, Injector, OnInit, ViewChild } from '@angular/core';
import { appModuleAnimation } from '@shared/animations/routerTransition';
import { AppComponentBase } from '@shared/common/app-component-base';
import { CM_CUSTOMER_ENTITY, CustomerServiceProxy, ExaminationServiceProxy, MED_EXAMINATION_ENTITY, MED_TREATMENT_DETAIL_ENTITY, CM_SERVICES_ENTITY, CM_SERVICE_TYPE_ENTITY, ServiceServiceProxy, ServiceTypeServiceProxy, CM_EMPLOYEE_ENTITY, EmployeeServiceProxy, FIN_TRANSACTION_ENTITY, TransactionServiceProxy } from '@shared/service-proxies/service-proxies';
import { LazyLoadEvent } from 'primeng/api';
import { Paginator } from 'primeng/paginator';
import { finalize } from 'rxjs/operators';
import { ActivatedRoute, Router } from '@node_modules/@angular/router';
import { CreateAppointmentModalComponent } from '../appointment-components/create-appointment-modal.component';
import { BsModalService, BsModalRef } from 'ngx-bootstrap/modal';
import { HostListener } from '@angular/core';
import { CreateTransactionModalComponent } from '../transaction-components/create-transaction-modal.component';
import { NotifyService } from '@node_modules/abp-ng2-module';
import { DateTime } from 'luxon';
import { CurrencyPipe } from '@angular/common';
import { CalendarModule } from 'primeng/calendar';
import { forkJoin } from 'rxjs';



// Mở rộng thực thể chi tiết phục vụ Binding và tính toán dữ liệu động trên UI

interface ExtendedTreatmentDetail extends MED_TREATMENT_DETAIL_ENTITY {
  tD_FINAL_PRICE_PER_UNIT: number;
  showDiscountPanel: boolean;
  displayPrice?: string;
}

@Component({
  templateUrl: './examination-edit.component.html',
  styleUrls: ['./examination-edit.component.scss'],
  animations: [appModuleAnimation()]
})

@HostListener('document:click', ['$event'])

export class ExaminationEditComponent extends AppComponentBase implements OnInit {

  @ViewChild('paginator', { static: true }) paginator!: Paginator;
  @ViewChild('createTransactionModal', { static: true }) createTransactionModal!: CreateTransactionModalComponent;


  // Danh mục dịch vụ chỉ định điều trị của phiếu hiện hành
  treatmentDetails: ExtendedTreatmentDetail[] = [];
  // Các trạng thái quản lý tài chính dòng & tổng hóa đơn (Compound Discount)
  subTotal = 0;
  globalDiscountType: 'VND' | 'PERCENT' = 'VND';
  globalDiscountValue = 0;
  debtAmount = 0;
  totalRawBeforeDiscount = 0;
  // Trạng thái quản lý cấu trúc Sơ đồ chọn Răng
  isToothModalOpen = false;
  toothType: 'ADULT' | 'CHILD' = 'ADULT';
  selectedRowForTooth: ExtendedTreatmentDetail | null = null;
  id = '';
  invoiceCreationDate = '';
  rawCreationDate: Date = new Date();
  maxCurrentDate = '';
  patientInfo: CM_CUSTOMER_ENTITY = new CM_CUSTOMER_ENTITY;
  examination: MED_EXAMINATION_ENTITY = new MED_EXAMINATION_ENTITY;

  // Định nghĩa mã hóa danh mục răng theo quy chuẩn quốc tế FDI
  adultTeethUR = [18, 17, 16, 15, 14, 13, 12, 11]; // Hàm trên bên phải (Quadrant 1)
  adultTeethUL = [21, 22, 23, 24, 25, 26, 27, 28]; // Hàm trên bên trái (Quadrant 2)
  adultTeethLL = [31, 32, 33, 34, 35, 36, 37, 38]; // Hàm dưới bên trái (Quadrant 3)
  adultTeethLR = [48, 47, 46, 45, 44, 43, 42, 41]; // Hàm dưới bên phải (Quadrant 4)

  childTeethUR = [55, 54, 53, 52, 51]; // Răng sữa hàm trên phải (Quadrant 5)
  childTeethUL = [61, 62, 63, 64, 65]; // Răng sữa hàm trên trái (Quadrant 6)
  childTeethLL = [71, 72, 73, 74, 75]; // Răng sữa hàm dưới trái (Quadrant 7)
  childTeethLR = [85, 84, 83, 82, 81]; // Răng sữa hàm dưới phải (Quadrant 8)
  alertVisible = true;
  // Quản lý trạng thái Dropdown chọn dịch vụ
  isDropdownOpen = false;
  searchKeyword = '';
  selectedTypeId: string | null = null;
  // Dữ liệu mock-up đại diện cho vùng lưu trữ Cache (ít thay đổi, truy cập nhiều)
  serviceTypes: CM_SERVICE_TYPE_ENTITY[] = [];

  cachedServices: CM_SERVICES_ENTITY[] = [];
  // Danh sách dịch vụ sau khi lọc để hiển thị lên UI Dropdown
  filteredServices: any[] = [];
  // Trạng thái điều khiển Modal dịch vụ dữ liệu lớn
  isServiceModalOpen = false;
  IsChange = false;
  modalSearchKeyword = '';
  selectedModalTypeId: string | null = null;
  // Mảng lưu trữ tạm thời các dịch vụ được tích chọn trong Modal trước khi ấn nút "Áp dụng"
  temporarySelectedServices: any[] = [];
  filteredModalServices: any[] = [];
  selectedDoctor = '';
  listDoctors: CM_EMPLOYEE_ENTITY[] = [];
  saving = false;
  paymentLogs: FIN_TRANSACTION_ENTITY[] = []
  isAdminBypass = false;
  // inputModel: CM_CUSTOMER_ENTITY = new CM_CUSTOMER_ENTITY();
  constructor(
    injector: Injector,
    private _customerService: CustomerServiceProxy,
    private _examinationService: ExaminationServiceProxy,
    private _serviceService: ServiceServiceProxy,
    private _serviceTypeService: ServiceTypeServiceProxy,
    private activeRoute: ActivatedRoute,
    private _employeeService: EmployeeServiceProxy,
    private _transactionService: TransactionServiceProxy,
    private _notifyService: NotifyService,
    private _router: Router,
    private _currencyPipe: CurrencyPipe
  ) {
    super(injector);
    this.id = this.getRouteParam('id');
    console.log(this);
  }
  ngOnInit(): void {
    this.loadData();
  }
  deleteCustomer(): void {
    // this.message.confirm(
    //             'Bạn có chắc chắn muốn xóa lịch hẹn này không?',
    //             'Xác nhận xóa',
    //             (isConfirmed) => {
    //                 if (isConfirmed) {
    //                     this._customerService.cM_CUSTOMER_Del(this.inputModel.cuS_ID).subscribe(() => {
    //                     this.notify.success(this.l('Xóa khách hàng thành công'));
    //                     this.goBack();
    //                     });
    //                 }
    //             }
    //         );
  }
  loadData(): void {
    if (this.id.startsWith('KH')) {
      this.getCustomer(this.id);
      this.getTypeService();
      this.getService();
      this.getDoctor();
      this.onSetCreateDT();
    }
    else if (this.id.startsWith('EXM')) {
      this.loadExaminationData(this.id);
    }
    else {
      this.notify.error("Không tồn tại ID");
    }
  }
  loadExaminationData(id: string): void {
    this.saving = true;
    // Kích hoạt load trước các danh mục bổ trợ độc lập
    this.getTypeService();
    this.getDoctor();

    forkJoin({
      services: this._serviceService.cM_SERVICES_GetByType('', ''),
      examinationResult: this._examinationService.mED_EXAMINATION_GetById(id)
    })
      .pipe(finalize(() => (this.saving = false)))
      .subscribe({
        next: (res) => {
          // 1. Gán danh mục dịch vụ vào cache trước để sẵn sàng tra cứu
          this.cachedServices = res.services || [];
          this.alertVisible = true;

          const result = res.examinationResult;
          if (!result) return;

          // 2. Gán thông tin phiếu khám tổng quan
          this.examination = result;
          if (this.examination.exM_DATE) {
            const parsedDate = new Date(this.examination.exM_DATE);
            if (!isNaN(parsedDate.getTime())) {
              this.invoiceCreationDate = parsedDate.toISOString().split('T')[0];
            }
          }

          // 3. Tiến hành map mảng dịch vụ chi tiết (Bảo đảm cachedServices đã có data 100%)
          this.treatmentDetails = (result.treatmentDetails || []).map((dt: any) => {
            const unitPrice = Number(dt.tD_UNIT_PRICE || 0);
            const qty = Number(dt.tD_QUANTITY || 1);
            const discountAmt = Number(dt.tD_DISCOUNT_AMOUNT || 0);
            const finalPrice = Number(dt.tD_FINAL_PRICE || 0);
            const status = dt.tD_STATUS !== undefined ? dt.tD_STATUS : 0;

            const srvId = dt.tD_SRV_ID || '';
            const cached = this.cachedServices?.find(s => s.srV_ID === srvId);

            const discountPerUnit = qty > 0 ? Math.round(discountAmt / qty) : 0;
            const finalPricePerUnit = unitPrice - discountPerUnit;

            const row = new MED_TREATMENT_DETAIL_ENTITY() as ExtendedTreatmentDetail;

            row.tD_ID = dt.tD_ID;
            row.tD_EXM_ID = dt.tD_EXM_ID || this.examination.exM_ID;
            row.tD_SRV_ID = srvId;
            row.tD_TOOTH_NUMBER = dt.tD_TOOTH_NUMBER || dt.TD_TOOTH_NUMBER || '';
            row.tD_QUANTITY = qty;
            row.tD_UNIT_PRICE = unitPrice;
            row.tD_DISCOUNT_AMOUNT = discountAmt;
            row.tD_FINAL_PRICE = finalPrice;
            row.tD_STATUS = +status;
            row.tD_ASSIGNED_DOCTOR_ID = dt.tD_ASSIGNED_DOCTOR_ID;
            row.tD_WARRANTY_EXPIRED_DATE = dt.tD_WARRANTY_EXPIRED_DATE || '';
            row.tD_WARRANTY_START_DATE = dt.tD_WARRANTY_START_DATE || '';

            // Biện luận trạng thái hiển thị tích bảo hành dựa trên mốc ngày hoặc cấu hình gốc
            if (row.tD_STATUS === 2) {
              if (row.tD_WARRANTY_START_DATE && row.tD_WARRANTY_EXPIRED_DATE) {
                row.tD_HAS_WARRANTY = row.tD_WARRANTY_START_DATE !== row.tD_WARRANTY_EXPIRED_DATE;
              } else {
                row.tD_HAS_WARRANTY = false;
              }
            } else {
              row.tD_HAS_WARRANTY = cached ? (cached.haS_WARRANTY || false) : false;
            }

            row.srV_NAME = cached ? cached.srV_NAME : (dt.srV_NAME || 'Dịch vụ chỉ định');
            row.discountType = dt.discountType || 'VND';
            row.discountValue = Number(dt.discountValue || 0);
            row.tD_FINAL_PRICE_PER_UNIT = finalPricePerUnit;
            row.showDiscountPanel = false;
            row.displayPrice = unitPrice.toLocaleString('en-US');

            return row;
          });

          // 4. Bóc tách ngược phần "Giảm giá thêm" ở đáy hóa đơn
          const totalRowDiscount = this.treatmentDetails.reduce((sum, item) => sum + Number(item.tD_DISCOUNT_AMOUNT || 0), 0);
          const totalInvoiceDiscount = Number(this.examination.exM_TOTAL_DISCOUNT || 0);
          this.globalDiscountValue = (totalInvoiceDiscount - totalRowDiscount) > 0 ? (totalInvoiceDiscount - totalRowDiscount) : 0;
          this.globalDiscountType = 'VND';

          // 5. Đồng bộ thông tin phụ liên quan
          this.selectedDoctor = this.examination.exM_DOCTOR_ID;
          this.getCustomer(this.examination.exM_PATIENT_ID);
          this.getPaymentLogs();
          this.calculateInvoice();
        },
        error: () => {
          this.notify.error("Lỗi tải dữ liệu phiếu khám");
        }
      });
  }
  openServiceModal(): void {
    this.isServiceModalOpen = true;
    this.modalSearchKeyword = '';
    this.selectedModalTypeId = null;
    this.temporarySelectedServices = [];
    this.filterModalServices();
  }
  closeServiceModal(): void {
    this.isServiceModalOpen = false;
  }

  selectModalType(typeId: string | null): void {
    this.selectedModalTypeId = typeId;
    this.filterModalServices();
  }
  filterModalServices(): void {
    const keyword = (this.modalSearchKeyword || '').trim().toLowerCase();

    // Giả định bản gốc lưu trong 'allServices' hoặc 'cachedServices' của bạn
    let targetServices = this.cachedServices || [];

    // 1. Lọc theo danh mục (Sidebar trái) nếu có chọn
    if (this.selectedModalTypeId !== null) {
      targetServices = targetServices.filter(s => s.srV_TYPEID === this.selectedModalTypeId || s.srV_TYPEID === this.selectedModalTypeId);
    }

    // 2. Lọc theo từ khóa Search (Hỗ trợ cả Tiếng Việt có dấu/không dấu và đúng trường API)
    if (keyword) {
      this.filteredModalServices = targetServices.filter(srv => {
        const name = (srv.srV_NAME || '').toLowerCase();
        const code = (srv.srV_CODE || '').toLowerCase();

        return name.includes(keyword) || code.includes(keyword);
      });
    } else {
      this.filteredModalServices = [...targetServices];
    }
  }
  toggleSelectService(srv: any): void {
    const index = this.temporarySelectedServices.findIndex(x => x.srV_ID === srv.srV_ID);
    if (index > -1) {
      this.temporarySelectedServices.splice(index, 1);
    } else {
      this.temporarySelectedServices.push(srv);
    }
  }
  isServiceSelectedInModal(srv: any): boolean {
    return this.temporarySelectedServices.some(x => x.srV_ID === srv.srV_ID);
  }
  applySelectedServices(): void {
    this.temporarySelectedServices.forEach(srv => {
      const isAlreadyExist = this.treatmentDetails.some(x => x.tD_SRV_ID === srv.srV_ID);
      if (!isAlreadyExist) {
        this.addNewServiceRow(srv.srV_ID, srv.srV_NAME, srv.srV_PRICE, srv.haS_WARRANTY);
      }
    });
    this.closeServiceModal();
  }
  openToothChart(item: ExtendedTreatmentDetail): void {
    this.selectedRowForTooth = item;
    this.isToothModalOpen = true;
  }
  closeToothChart(): void {
    this.isToothModalOpen = false;
    this.selectedRowForTooth = null;
  }
  toggleTooth(tooth: number): void {
    if (!this.selectedRowForTooth) return;

    let currentTeeth = this.selectedRowForTooth.tD_TOOTH_NUMBER
      ? this.selectedRowForTooth.tD_TOOTH_NUMBER.split(',').map(t => t.trim()).filter(t => t !== '')
      : [];

    const toothStr = tooth.toString();
    const index = currentTeeth.indexOf(toothStr);

    if (index > -1) {
      currentTeeth.splice(index, 1); // Đã chọn thì xóa bỏ
    } else {
      currentTeeth.push(toothStr); // Chưa chọn thì thêm mới
    }

    currentTeeth.sort((a, b) => parseInt(a) - parseInt(b));
    this.selectedRowForTooth.tD_TOOTH_NUMBER = currentTeeth.join(', ');

    // CẬP NHẬT: Số lượng dòng dịch vụ bằng tổng số răng đã tích chọn (Tối thiểu là 1 nếu xóa hết răng)
    this.selectedRowForTooth.tD_QUANTITY = currentTeeth.length > 0 ? currentTeeth.length : 1;

    // Tính toán lại tài chính dựa trên số lượng mới cập nhật
    this.onQuantityChange(this.selectedRowForTooth);
  }
  isSelected(tooth: number): boolean {
    if (!this.selectedRowForTooth || !this.selectedRowForTooth.tD_TOOTH_NUMBER) return false;
    const currentTeeth = this.selectedRowForTooth.tD_TOOTH_NUMBER.split(',').map(t => parseInt(t.trim()));
    return currentTeeth.includes(tooth);
  }
  selectUpperJaw(): void {
    if (!this.selectedRowForTooth) return;
    const upperTeeth = this.toothType === 'ADULT'
      ? [...this.adultTeethUR, ...this.adultTeethUL]
      : [...this.childTeethUR, ...this.childTeethUL];
    this.mergeSelectedTeeth(upperTeeth);
  }
  selectLowerJaw(): void {
    if (!this.selectedRowForTooth) return;
    const lowerTeeth = this.toothType === 'ADULT'
      ? [...this.adultTeethLR, ...this.adultTeethLL]
      : [...this.childTeethLR, ...this.childTeethLL];
    this.mergeSelectedTeeth(lowerTeeth);
  }
  selectAllTeeth(): void {
    if (!this.selectedRowForTooth) return;
    const allTeeth = this.toothType === 'ADULT'
      ? [...this.adultTeethUR, ...this.adultTeethUL, ...this.adultTeethLR, ...this.adultTeethLL]
      : [...this.childTeethUR, ...this.childTeethUL, ...this.childTeethLR, ...this.childTeethLL];
    this.mergeSelectedTeeth(allTeeth);
  }
  executeRowFinancialCalculation(item: ExtendedTreatmentDetail, triggerSource: 'UNIT_PRICE' | 'DISCOUNT' | 'FINAL_PER_UNIT' | 'QUANTITY'): void {
    if (!item) return;

    const qty = Number(item.tD_QUANTITY || 0);
    const unitPrice = Number(item.tD_UNIT_PRICE || 0);

    item.discountType = item.discountType || 'VND';
    item.discountValue = Number(item.discountValue) || 0;

    switch (triggerSource) {
      case 'UNIT_PRICE':
      case 'QUANTITY':
      case 'DISCOUNT':
        // CÔNG THỨC MỚI: Tính toán mức giảm trên ĐƠN GIÁ của 1 đơn vị trước
        let discountPerUnit = 0;

        if (item.discountType === 'PERCENT') {
          if (item.discountValue > 100) item.discountValue = 100;
          discountPerUnit = Math.round(unitPrice * (item.discountValue / 100));
        } else {
          if (item.discountValue > unitPrice) item.discountValue = unitPrice; // Không giảm quá đơn giá gốc
          discountPerUnit = item.discountValue;
        }

        // 1. Đơn giá sau khi giảm của 1 đơn vị
        item.tD_FINAL_PRICE_PER_UNIT = unitPrice - discountPerUnit;

        // 2. Thành tiền tổng của dòng = Đơn giá sau giảm x Số lượng
        item.tD_FINAL_PRICE = item.tD_FINAL_PRICE_PER_UNIT * qty;

        // 3. Tổng số tiền giảm giá của cả dòng (để lưu DB báo cáo kế toán)
        item.tD_DISCOUNT_AMOUNT = discountPerUnit * qty;
        break;

      case 'FINAL_PER_UNIT':
        // Trường hợp bác sĩ gõ thẳng vào ô "Giá sau giảm" (Đơn giá sau giảm)
        if (item.tD_FINAL_PRICE_PER_UNIT > unitPrice) item.tD_FINAL_PRICE_PER_UNIT = unitPrice;
        if (item.tD_FINAL_PRICE_PER_UNIT < 0) item.tD_FINAL_PRICE_PER_UNIT = 0;

        // 1. Thành tiền tổng = Đơn giá sau giảm mới x Số lượng
        item.tD_FINAL_PRICE = item.tD_FINAL_PRICE_PER_UNIT * qty;

        // 2. Tính mức chênh lệch giảm giá trên mỗi đơn vị
        const diffDiscountPerUnit = unitPrice - item.tD_FINAL_PRICE_PER_UNIT;
        item.tD_DISCOUNT_AMOUNT = diffDiscountPerUnit * qty;

        // 3. Quy đổi ngược lại giá trị hiển thị ở Popover giảm giá dòng
        if (item.discountType === 'PERCENT') {
          item.discountValue = unitPrice > 0 ? Math.round((diffDiscountPerUnit / unitPrice) * 100) : 0;
        } else {
          item.discountValue = diffDiscountPerUnit;
        }
        break;
    }

    // ĐỒNG BỘ TUYỆT ĐỐI các trường chữ viết hoa phục vụ Backend
    item.tD_QUANTITY = item.tD_QUANTITY;
    item.tD_UNIT_PRICE = item.tD_UNIT_PRICE;
    item.tD_DISCOUNT_AMOUNT = item.tD_DISCOUNT_AMOUNT;
    item.tD_FINAL_PRICE = item.tD_FINAL_PRICE;

    // Chạy lại bộ tính toán hóa đơn tổng toàn diện
    this.calculateInvoice();
  }
  calculateInvoice(): void {
    // A. Tổng chưa giảm (₫): Cộng dồn (Đơn giá gốc * Số lượng) của mọi dòng
    this.totalRawBeforeDiscount = this.treatmentDetails.reduce((sum, item) => {
      return sum + (Number(item.tD_UNIT_PRICE || 0) * Number(item.tD_QUANTITY || 0));
    }, 0);

    // B. Tổng tích lũy tiền giảm giá thực tế trực tiếp từ các dòng
    const totalRowDiscountAmount = this.treatmentDetails.reduce((sum, item) => {
      return sum + Number(item.tD_DISCOUNT_AMOUNT || 0);
    }, 0);

    // C. Tổng tiền tạm tính sau khi đã trừ giảm giá dòng (Làm mốc để tính tiếp Giảm giá thêm tổng)
    this.subTotal = this.treatmentDetails.reduce((sum, item) => {
      return sum + Number(item.tD_FINAL_PRICE || 0);
    }, 0);

    // D. Giảm giá thêm (₫): Xử lý ô giảm giá thêm toàn hóa đơn (Global Discount)
    this.globalDiscountType = this.globalDiscountType || 'VND';
    this.globalDiscountValue = Number(this.globalDiscountValue) || 0;

    let invoiceGlobalDiscountAmount = 0;
    if (this.globalDiscountType === 'PERCENT') {
      if (this.globalDiscountValue > 100) this.globalDiscountValue = 100;
      invoiceGlobalDiscountAmount = Math.round(this.subTotal * (this.globalDiscountValue / 100));
    } else {
      if (this.globalDiscountValue > this.subTotal) this.globalDiscountValue = this.subTotal;
      invoiceGlobalDiscountAmount = this.globalDiscountValue;
    }

    // E. Tổng giá giảm (₫): = (Tổng giảm trực tiếp trên các dòng) + (Giảm giá thêm của tổng hóa đơn)
    this.examination.exM_TOTAL_DISCOUNT = totalRowDiscountAmount + invoiceGlobalDiscountAmount;

    // F. Tổng tiền (₫): = Tổng chưa giảm - Tổng giá giảm
    this.examination.exM_FINAL_AMOUNT = this.totalRawBeforeDiscount - this.examination.exM_TOTAL_DISCOUNT;
    if (this.examination.exM_FINAL_AMOUNT < 0) this.examination.exM_FINAL_AMOUNT = 0;

    // G. Đồng bộ công nợ mặc định
    this.debtAmount = this.examination.exM_FINAL_AMOUNT - (this.examination.totaL_PAID || 0);
  }
  // Khi sửa ô "Giảm giá thêm" ở phần tổng hóa đơn dưới đáy màn hình
  onGlobalDiscountValueChange(value: string): void {
    this.globalDiscountValue = this.parseFormattedNumber(value);
    this.calculateInvoice();
  }
  // Khi đổi kiểu "Giảm giá thêm" ở đáy màn hình (% <-> VND)
  onGlobalDiscountTypeChange(): void {
    this.globalDiscountValue = 0;
    this.calculateInvoice();
  }

  addNewServiceRow(srvId: string, srvName: string, price: number, hasWarranty: boolean): void {
    const newDetail: ExtendedTreatmentDetail = {
      tD_ID: '',
      tD_EXM_ID: '',
      tD_SRV_ID: srvId,
      srV_NAME: srvName,
      tD_TOOTH_NUMBER: '',
      tD_QUANTITY: 1,
      tD_UNIT_PRICE: price,
      tD_DISCOUNT_AMOUNT: 0,
      tD_FINAL_PRICE_PER_UNIT: price,
      tD_FINAL_PRICE: price,
      tD_ASSIGNED_DOCTOR_ID: this.examination.exM_DOCTOR_ID,

      // Khởi tạo trạng thái mặc định: 0 ứng với "Chưa điều trị"
      tD_STATUS: 0,

      discountType: 'VND',
      discountValue: 0,
      showDiscountPanel: false,
      tD_WARRANTY_EXPIRED_DATE: '',
      tD_WARRANTY_START_DATE: '',
      tD_HAS_WARRANTY: hasWarranty
    } as any as ExtendedTreatmentDetail;

    this.treatmentDetails.push(newDetail);
    this.calculateInvoice();
  }
  onSearchFocus(): void {
    this.isDropdownOpen = true;
    this.filterServices();
  }
  filterServices(): void {
    const keyword = this.searchKeyword.toLowerCase().trim();

    const rawFiltered = this.cachedServices.filter(srv => {
      // 1. Kiểm tra điều kiện nhóm danh mục nếu bác sĩ đang chọn một Tab cụ thể
      const matchesType = this.selectedTypeId ? srv.srV_TYPEID === this.selectedTypeId : true;

      // 2. Kiểm tra điều kiện từ khóa (Khớp theo Tên dịch vụ hoặc Mã Procedure Code viết tắt)
      const matchesKeyword = keyword ?
        (
          srv.srV_NAME.toLowerCase().includes(keyword) ||
          srv.srV_CODE.toLowerCase().includes(keyword)
        ) : true;

      return matchesType && matchesKeyword;
    });

    // Trích xuất lấy đúng 10 bản ghi khớp nhất để render lên UI dropdown
    this.filteredServices = rawFiltered.slice(0, 10);
  }
  filterByServiceType(typeId: string | null): void {
    this.selectedTypeId = typeId;
    this.filterServices();
  }
  selectService(srv: any): void {
    // Gọi hàm nạp thêm dòng mới vào bảng chỉ định điều trị ngoài màn hình chính
    this.addNewServiceRow(srv.srV_ID, srv.srV_NAME, srv.srV_PRICE, srv.haS_WARRANTY);

    // Tiến hành reset trạng thái ô tìm kiếm và đóng hộp thoại dropdown
    this.searchKeyword = '';
    this.selectedTypeId = null;
    this.isDropdownOpen = false;
  }

  removeRow(index: number): void {
    this.treatmentDetails.splice(index, 1);
    this.calculateInvoice();
  }

  onSaveExamination(): void {
    // 1. Chạy lại hàm tổng hóa đơn một lần cuối trước khi đóng gói để đảm bảo số liệu chính xác tuyệt đối
    this.calculateInvoice();

    // 2. Validate nhanh dữ liệu cơ bản
    if (!this.examination.exM_PATIENT_ID) {
      this.notify.error('Vui lòng chọn khách hàng trước khi lưu phiếu!');
      return;
    }
    if (this.treatmentDetails.length === 0) {
      this.notify.error('Vui lòng chỉ định ít nhất một dịch vụ hoặc răng điều trị!');
      return;
    }

    this.saving = true;

    // 3. Chuẩn hóa cấu trúc mảng danh sách chi tiết (Insert Data Map)
    const formattedDetails = this.treatmentDetails.map((item, index) => {
      // Khởi tạo một instance mới từ class gốc của Service Proxy
      const detail = new MED_TREATMENT_DETAIL_ENTITY();

      // Gán dữ liệu vào instance mới
      detail.tD_QUANTITY = Number(item.tD_QUANTITY || 0);
      detail.tD_UNIT_PRICE = Number(item.tD_UNIT_PRICE || 0);
      detail.tD_DISCOUNT_AMOUNT = Number(item.tD_DISCOUNT_AMOUNT || 0);
      detail.tD_FINAL_PRICE = Number(item.tD_FINAL_PRICE || 0);
      detail.discountType = Number(item.discountValue || 0) > 0 ? item.discountType : '';
      detail.discountValue = Number(item.discountValue || 0)
      detail.tD_STATUS = item.tD_STATUS !== undefined ? Number(item.tD_STATUS) : 0;

      // Đảm bảo sao chép các thuộc tính định danh quan trọng khác
      detail.tD_ID = item.tD_ID || '';
      detail.tD_EXM_ID = item.tD_EXM_ID || this.examination.exM_ID;
      detail.tD_SRV_ID = item.tD_SRV_ID;
      detail.tD_TOOTH_NUMBER = item.tD_TOOTH_NUMBER;
      detail.tD_ASSIGNED_DOCTOR_ID = item.tD_ASSIGNED_DOCTOR_ID;
      detail.tD_WARRANTY_EXPIRED_DATE = item.tD_WARRANTY_EXPIRED_DATE;
      detail.tD_WARRANTY_START_DATE = item.tD_WARRANTY_START_DATE;

      return detail; // Trả về instance có đầy đủ hàm toJSON()
    });

    // 4. Đóng gói dữ liệu tổng thể gửi lên Backend Service Proxy
    // Gán danh sách chi tiết dịch vụ đã chuẩn hóa vào thực thể phiếu khám chính
    this.examination.treatmentDetails = formattedDetails as any;

    // Gán các thông số tổng tiền cuối cùng thu được từ hàm calculateInvoice()
    this.examination.exM_DATE = this.invoiceCreationDate.toString();
    this.examination.makeR_ID = this.appSession.user.userName;
    this.examination.exM_DOCTOR_ID = this.selectedDoctor;
    this.examination.exM_TOTAL_RAW = this.totalRawBeforeDiscount; // Tổng chưa giảm
    this.examination.exM_SUB_TOTAL = this.subTotal;

    // Lưu ý: exM_TOTAL_DISCOUNT và exM_FINAL_AMOUNT đã được tự động đồng bộ trong hàm calculateInvoice()

    if (!this.examination.exM_ID) {
      this._examinationService
        .mED_EXAMINATION_Ins(this.examination)
        .pipe(finalize(() => (this.saving = false)))
        .subscribe({
          next: (result) => {
            if (result.result == '0') {
              this.examination.exM_CODE = result.ids;
              this.examination.exM_ID = result.id;
              if(this.examination.exM_ID) {
                this.loadExaminationData(this.examination.exM_ID);
              }
              
              this.notify.success(this.l('Thêm mới phiếu điều trị thành công'));
            }
            else {
              this.notify.error('Thêm mới thất bại!.' + result.errorDesc);
            }
          },
          error: (err) => {
            this.notify.error('Đã xảy ra lỗi hệ thống trong quá trình lưu dữ liệu!');
            console.error('Lỗi API Insert Examination:', err);
          }
        });
    }
    else {
      this._examinationService
        .mED_EXAMINATION_Upd(this.examination)
        .pipe(finalize(() => (this.saving = false)))
        .subscribe({
          next: (result) => {
            if (result.result == '0') {
              this.notify.success(this.l('Chỉnh sửa phiếu điều trị thành công'));
            }
            else {
              this.notify.error('Chỉnh sửa thất bại!.' + result.errorDesc);
            }
          },
          error: (err) => {
            this.notify.error('Đã xảy ra lỗi hệ thống trong quá trình lưu dữ liệu!');
            console.error('Lỗi API Insert Examination:', err);
          }
        });
    }

  }
  clearSelectedTeeth(): void {
    if (this.selectedRowForTooth) {
      this.selectedRowForTooth.tD_TOOTH_NUMBER = '';
      // CẬP NHẬT: Trả số lượng dòng về 1 khi không chọn chiếc răng nào
      this.selectedRowForTooth.tD_QUANTITY = 1;
      this.onQuantityChange(this.selectedRowForTooth);
    }
    this.closeToothChart();
  }
  openReceiptModal(): void {
    this.createTransactionModal.transactionForm.fT_TYPE = 1;
    this.createTransactionModal.transactionForm.fT_EXM_ID = this.examination.exM_ID;
    this.createTransactionModal.selectedExm = this.examination.exM_ID;
    this.createTransactionModal.transactionForm.notes = this.examination.exM_CODE;
    this.createTransactionModal.transactionForm.patienT_ID = this.examination.exM_PATIENT_ID;
    this.createTransactionModal.selectedPatient = this.examination.exM_PATIENT_ID;
    this.createTransactionModal.transactionForm.categorY_ID = '1';
    this.createTransactionModal.selectedCategory = '1';
    this.createTransactionModal.show();
  }
  goBack(): void {
    this._router.navigate(['/app/admin', 'customer-list']);
  }
  getRouteParam(key: string): any {
    return (this.activeRoute.params as any).value[key];
  }

  getCustomer(id: string): void {
    this._customerService
      .cM_CUSTOMER_GetById(id)
      .pipe(finalize(() => (this.alertVisible = true)))
      .subscribe((result) => {
        this.patientInfo = result;
        this.examination.exM_PATIENT_ID = id;
      });
  }
  getTypeService(): void {
    this._serviceTypeService
      .cM_SERVICES_GetAll()
      .pipe(finalize(() => (this.alertVisible = true)))
      .subscribe((result) => {
        this.serviceTypes = result;
      });
  }
  getService(): void {
    this._serviceService
      .cM_SERVICES_GetByType('', '')
      .pipe(finalize(() => (this.alertVisible = true)))
      .subscribe((result) => {
        this.cachedServices = result;
      });
  }
  getDoctor(): void {
    this._employeeService.cM_EMPLOYEE_DROPDOWNLIST('Bác Sĩ').subscribe(res => {
      this.listDoctors = res;
      if (!this.selectedDoctor) {
        this.selectedDoctor = this.examination.exM_DOCTOR_ID = this.listDoctors.length > 0
          ? this.listDoctors.reduce((max, current) =>
            current.emP_NO > max.emP_NO ? current : max
          ).emP_ID
          : '';
      }
    });
  }
  getPaymentLogs(): void {
    this._transactionService.fIN_TRANSACTION_GetLogByExm(this.examination.exM_ID).subscribe(res => {
      this.paymentLogs = res;
    });
  }
  hideAlert(): void {
    this.alertVisible = false;
  }
  onQuantityChange(item: ExtendedTreatmentDetail): void {
    if (!item.tD_QUANTITY || item.tD_QUANTITY < 1) item.tD_QUANTITY = 1;
    this.executeRowFinancialCalculation(item, 'QUANTITY');
  }
  onDiscountValueChange(item: ExtendedTreatmentDetail, value: string): void {
    item.discountValue = this.parseFormattedNumber(value);
    this.executeRowFinancialCalculation(item, 'DISCOUNT');
  }

  // Khi thay đổi loại giảm giá dòng (% <-> VND)
  onDiscountTypeChange(item: ExtendedTreatmentDetail): void {
    item.discountValue = 0;
    item.tD_DISCOUNT_AMOUNT = 0;
    this.executeRowFinancialCalculation(item, 'DISCOUNT');
  }
  // Khi sửa trực tiếp ô "Giá sau giảm" trên lưới
  onFinalPricePerUnitChange(item: ExtendedTreatmentDetail, value: string): void {
    item.tD_FINAL_PRICE_PER_UNIT = this.parseFormattedNumber(value);
    this.executeRowFinancialCalculation(item, 'FINAL_PER_UNIT');
  }


  onStatusChange(item: ExtendedTreatmentDetail): void {
    if (item.tD_STATUS !== 0) {
      item.showDiscountPanel = false;
    }

    if (item.tD_STATUS === 2) {
      // 1. Kiểm tra xem dịch vụ này trong danh mục có cấu hình bảo hành không
      const hasWarranty = this.cachedServices.find(x => x.srV_ID === item.tD_SRV_ID)?.haS_WARRANTY;

      if (!hasWarranty) {
        // CÚ PHÁP SỬA LỖI 1900: Dịch vụ KHÔNG bảo hành thì đồng bộ ngày hết hạn = ngày bắt đầu (ngày hiện tại)
        // Điều này ngăn chặn việc Database tự ép giá trị null về ngày mặc định 01/01/1900
        const nowIso = DateTime.local().toISODate();
        item.tD_WARRANTY_START_DATE = nowIso;
        item.tD_WARRANTY_EXPIRED_DATE = nowIso;
        return;
      }

      // 2. Nếu CÓ bảo hành -> Tiến hành tính toán thời hạn dựa vào số tháng cấu hình
      if (!item.tD_WARRANTY_EXPIRED_DATE ||
        item.tD_WARRANTY_EXPIRED_DATE === '01/01/1900 00:00:00' ||
        item.tD_WARRANTY_EXPIRED_DATE.includes('1900')) {

        item.tD_WARRANTY_START_DATE = DateTime.local().toISODate();

        const srvOrigin = this.cachedServices?.find(x => x.srV_ID === item.tD_SRV_ID);
        const warrantyMonths = Number(srvOrigin?.warrantY_PERIOD || 0);

        if (warrantyMonths > 0) {
          item.tD_WARRANTY_EXPIRED_DATE = DateTime.local().plus({ months: warrantyMonths }).toISODate();
        } else {
          item.tD_WARRANTY_EXPIRED_DATE = DateTime.local().toISODate();
        }
      }
    } else {
      // Nếu chuyển trạng thái ngược lại từ Hoàn tất về trạng thái khác thì reset về ngày hiện tại 
      // để tránh việc database gán giá trị 1900 khi lưu null
      const nowIso = DateTime.local().toISODate();
      item.tD_WARRANTY_START_DATE = nowIso;
      item.tD_WARRANTY_EXPIRED_DATE = nowIso;
    }
  }
  convertMonthsToYears(input: any | number | undefined | null): string {
    let months = 0;

    if (input && typeof input === 'object') {
      if (+input.tD_STATUS === 2) {
        if (!input.tD_WARRANTY_EXPIRED_DATE) {
          return 'Có bảo hành';
        }

        // SỬA TẠI ĐÂY: Sử dụng hàm parse an toàn để không bị lỗi "Invalid DateTime"
        const startDate = input.tD_WARRANTY_START_DATE
          ? this.parseToLuxon(input.tD_WARRANTY_START_DATE).startOf('day')
          : DateTime.local().startOf('day');

        const expiredDate = this.parseToLuxon(input.tD_WARRANTY_EXPIRED_DATE).startOf('day');

        // Nếu parse lỗi vì lý do gì đó, kiểm tra tính hợp lệ trước khi tính toán
        if (!startDate.isValid || !expiredDate.isValid) {
          return 'Có bảo hành';
        }

        const diffInMonths = expiredDate.diff(startDate, 'months').months;
        months = Math.max(0, Math.round(diffInMonths));
      }
      else {
        const srvOrigin = this.cachedServices?.find(x => x.srV_ID === input.tD_SRV_ID);
        months = Number(srvOrigin?.warrantY_PERIOD || 0);
        if (months <= 0) return 'Có bảo hành';
      }
    }
    else {
      months = Number(input || 0);
      if (months <= 0) return 'Có bảo hành';
    }

    // --- XỬ LÝ CHUỖI HIỂN THỊ LUXURY ---
    if (months <= 0) return 'Có bảo hành';

    const years = Math.floor(months / 12);
    const remainingMonths = months % 12;

    if (years > 0 && remainingMonths > 0) {
      return `${years} năm ${remainingMonths} th`;
    } else if (years > 0) {
      return `${years} năm`;
    } else {
      return `${months} tháng`;
    }
  }
  onWarrantyDateChange(newDateStr: string, item: any): void {
    if (!newDateStr) return;

    // Cập nhật lại ngày hết hạn mới cho dòng
    item.tD_WARRANTY_EXPIRED_DATE = newDateStr;

    // Tính toán số tháng chênh lệch từ ngày hiện tại đến ngày hết hạn mới bằng Luxon
    const today = DateTime.local().startOf('day');
    const newExpiredDate = DateTime.fromISO(newDateStr).startOf('day');

    if (newExpiredDate < today) {
      this.notify.warn('Ngày hết hạn bảo hành không được nhỏ hơn ngày hiện tại!');
      // Reset về mặc định dựa trên số tháng cũ nếu cần
      return;
    }

    // Tính toán số tháng chênh lệch chính xác
    const diffInMonths = newExpiredDate.diff(today, 'months').months;

    // Làm tròn số tháng (ví dụ: 11.9 tháng hoặc 12.1 tháng về đúng chu kỳ nguyên số)
    item.warrantY_PERIOD = Math.max(0, Math.round(diffInMonths));
  }
  toggleDiscountPanel(item: ExtendedTreatmentDetail, event: Event): void {
    event.stopPropagation(); // Ngăn sự kiện click lan ra ngoài làm đóng panel ngay lập tức

    // Chỉ cho phép mở khi ở trạng thái Chưa điều trị (0)
    if (+item.tD_STATUS === 0) {
      // Đóng tất cả các panel khác trước khi mở panel này (tùy chọn)
      this.treatmentDetails.forEach(d => {
        if (d !== item) d.showDiscountPanel = false;
      });

      item.showDiscountPanel = !item.showDiscountPanel;
    }
  }
  onSetCreateDT(): void {
    const today = new Date();
    this.maxCurrentDate = today.toISOString().split('T')[0];

    // 2. Nếu là tạo mới: Mặc định lấy ngày hiện tại
    // Nếu là chế độ chỉnh sửa (Edit mode): Đổ dữ liệu cũ từ API vào
    if (this.examination && this.examination.exM_DATE) {
      this.rawCreationDate = new Date(this.examination.exM_DATE);
      this.invoiceCreationDate = this.rawCreationDate.toISOString().split('T')[0];
    } else {
      this.rawCreationDate = today;
      this.invoiceCreationDate = this.maxCurrentDate;

      // Đồng bộ vào object gốc ngay khi khởi tạo
      if (this.examination) {
        this.examination.exM_DATE = today.toString(); // Hoặc chuỗi ISO tùy Backend nhận định dạng nào
      }
    }
  }
  onCreationDateChange(newDateStr: string): void {
    if (!newDateStr) return;

    // Đổi về kiểu Date để gán vào Entity dữ liệu phiếu khám gửi lên API
    const selectedDate = new Date(newDateStr);

    // Đặt giờ/phút/giây theo thời gian hiện tại để tránh lỗi mốc giờ hệ thống 00:00
    const now = new Date();
    selectedDate.setHours(now.getHours(), now.getMinutes(), now.getSeconds());

    this.examination.exM_DATE = selectedDate.toString();
    console.log('Ngày tạo phiếu đã được điều chỉnh lùi về:', selectedDate);
  }

  onGridPriceRawChange(rawValue: string, item: ExtendedTreatmentDetail): void {
    if (!item) return;
    const cleanNumber = Number(String(rawValue).replace(/[^0-9]/g, '')) || 0;
    item.tD_UNIT_PRICE = cleanNumber;
    item.displayPrice = cleanNumber.toLocaleString('en-US');
    this.executeRowFinancialCalculation(item, 'UNIT_PRICE');
  }

  // Khi rê chuột ra ngoài ô đơn giá
  onGridPriceBlur(item: any): void {
    if (item) delete item.displayPrice;
  }

  toggleAdminBypass(): void {
    this.isAdminBypass = !this.isAdminBypass;
    if (this.isAdminBypass) {
      this.notify.info(this.l('Đã mở khóa toàn bộ lịch sử giao dịch dưới quyền Quản trị viên.'));
    }
  }
  editLog(log: FIN_TRANSACTION_ENTITY): void {
    this.createTransactionModal.transactionForm = log;
    this.createTransactionModal.selectedCategory = log.categorY_ID;
    this.createTransactionModal.selectedExm = log.fT_EXM_ID;
    this.createTransactionModal.show(log);
    this.isAdminBypass = false;
  }

  deleteLog(log: any, index: number): void {
    this.message.confirm(
      this.l('Bạn có chắc chắn muốn xóa lượt thanh toán trị giá {0} đ này?', this.formatNumber(log.totaL_AMOUNT)),
      this.l('Cảnh báo hệ thống'),
      (isConfirmed) => {
        if (isConfirmed) {
          this.saving = true;

          this._transactionService.fIN_TRANSACTION_Del(log.fT_ID, this.appSession.user.userName).subscribe({
            next: (res) => {

              if (res && res.result === '0') {
                this._notifyService.success('Xóa chứng từ và cập nhật công nợ thành công!');

                this.loadData();
              } else {
                this._notifyService.error(res.errorDesc || 'Xóa thất bại, vui lòng thử lại!');
              }
              this.saving = false;
            },
            error: (err) => {
              this.saving = false;
              this._notifyService.error('Có lỗi hệ thống xảy ra khi kết nối API xóa!');
              console.error(err);
            }
          });
        }
      }
    );
  }
  formatNumber(value: number | undefined | null): string {
    if (value === undefined || value === null) {
      return '';
    }

    // Chuyển số về dạng chuỗi và dùng Regex để chèn dấu phẩy mỗi 3 chữ số từ phải qua
    return value.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }
  printExamination(): void {
    if (!this.examination || !this.treatmentDetails || !this.patientInfo) return;

    // 1. Tạo hoặc tái sử dụng iframe ẩn phục vụ in ấn
    let iframe = document.getElementById('print-iframe') as HTMLIFrameElement;
    if (!iframe) {
      iframe = document.createElement('iframe');
      iframe.id = 'print-iframe';
      iframe.style.position = 'fixed';
      iframe.style.right = '0';
      iframe.style.bottom = '0';
      iframe.style.width = '0';
      iframe.style.height = '0';
      iframe.style.border = 'none';
      document.body.appendChild(iframe);
    }

    const doc = iframe.contentWindow?.document || iframe.contentDocument;
    if (!doc) return;

    const todayStr = new Date().toLocaleDateString('vi-VN');

    // 2. Cấu trúc HTML template in ấn chuẩn với dấu tick xanh được giữ màu
    let htmlContent = `
      <html>
      <head>
        <title>In Phiếu Hoá Đơn - ${this.examination.exM_CODE || ''}</title>
        <style>
          /* CẤU HÌNH TRANG IN KHỔ A5 DỌC TỐI ƯU MARGIN */
          @page { size: A5 portrait; margin: 8mm 10mm 8mm 10mm; }
          
          body { 
              font-family: "Times New Roman", Times, Baskerville, Georgia, serif !important; 
              color: #1e293b; 
              line-height: 1.35; 
              font-size: 12px; /* Hạ size chữ nền phù hợp kích thước giấy A5 */
              margin: 0; 
              padding: 0; 
          }
          
          .header-container { display: flex; justify-content: space-between; border-bottom: 1.5px solid #4f46e5; padding-bottom: 8px; margin-bottom: 12px; }
          .clinic-name { color: #4f46e5; margin: 0 0 3px 0; font-size: 16px; font-weight: bold; }
          .clinic-info { margin: 1px 0; color: #64748b; font-size: 11px; }
          .receipt-title-box { text-align: right; }
          .receipt-title-box h3 { margin: 0 0 3px 0; color: #0f172a; font-size: 15px; font-weight: bold; letter-spacing: 0.3px;}
          .receipt-title-box p { margin: 1px 0; font-family: monospace; font-size: 11px; }
          
          .section-title { font-size: 12px; font-weight: bold; color: #0f172a; border-left: 3px solid #4f46e5; padding-left: 6px; margin: 10px 0 6px 0; text-transform: uppercase; }
          .info-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 4px; margin-bottom: 12px; }
          .info-item span { color: #64748b; font-weight: bold; }
          .info-item strong { color: #0f172a; }

          /* Bảng Grid thu gọn khoảng đệm tránh tràn trang A5 */
          .print-table { 
              width: 100%; 
              border-collapse: separate !important; 
              border-spacing: 0 !important; 
              margin-top: 5px; 
              border-top: 1px solid #cbd5e1 !important;
              border-left: 1px solid #cbd5e1 !important;
          }
          
          .print-table th, 
          .print-table td { 
              padding: 6px 8px; /* Thu hẹp padding dọc ngang */
              border-bottom: 1px solid #cbd5e1 !important; 
              border-right: 1px solid #cbd5e1 !important; 
              font-size: 12px; 
              color: #0f172a;
              vertical-align: middle;
          }

          .print-table th {
              background-color: #f8fafc; 
              color: #475569; 
              font-weight: bold; 
              text-transform: uppercase;
              font-size: 11px;
          }
          
          .cell-end { text-align: right !important; padding-right: 8px !important; }
          .cell-center { text-align: center !important; }
          
          .summary-container { display: flex; justify-content: flex-end; margin-top: 12px; }
          .summary-box { width: 240px; }
          .summary-line { display: flex; justify-content: space-between; padding: 4px 0; border-bottom: 1px dashed #e2e8f0; font-size: 12px; }
          .summary-line.grand-total { border-top: 1.5px solid #0f172a; border-bottom: none; font-weight: bold; font-size: 13px; padding-top: 6px; }
          
          /* CO GỌN KHỐI CHỮ KÝ PHÙ HỢP DIỆN TÍCH ĐÁY GIẤY A5 */
          .print-footer-signatures-two-cols {
              display: flex !important;
              justify-content: space-between;
              align-items: flex-start;
              text-align: center;
              margin-top: 15px !important;
              page-break-inside: avoid !important;
          }

          .print-footer-signatures-two-cols .sig-col {
              width: 48%;
              display: flex;
              flex-direction: column;
              align-items: center;
          }

          .print-footer-signatures-two-cols .sig-title {
              font-weight: bold;
              font-size: 11pt;
              text-transform: uppercase;
              display: block;
              margin-bottom: 2px;
              color: #0f172a;
          }

          .print-footer-signatures-two-cols .sig-sub {
              font-size: 9pt;
              font-style: italic;
              margin: 0 0 4px 0 !important;
              color: #64748b;
          }

          .print-footer-signatures-two-cols .customer-sig-zone {
              height: 35px !important; /* Hạ chiều cao vùng ký tay trên giấy A5 */
              display: block;
          }

          .print-footer-signatures-two-cols .fw-bold.text-dark.small {
              display: block;
              margin-top: 40px !important; /* Giảm khoảng giật dòng hiển thị tên */
              font-size: 10pt;
              text-transform: uppercase;
              font-weight: bold;
          }

          .digital-signature-box {
              position: relative;
              border: 1.5px solid #FF0000;
              padding: 8px 12px;
              width: 100%;
              max-width: 340px;
              background-color: #FFFFFF;
              box-sizing: border-box;
              min-height: 85px; /* Hạ độ cao tối thiểu */
              display: flex;
              align-items: center;
              overflow: hidden;
          }

          .sig-content {
              display: flex;
              flex-direction: column;
              gap: 2px;
              color: #FF0000;
              font-size: 11px; /* Đưa size chữ thông tin ký số về 11px */
              font-weight: bold;
              line-height: 1.4;
              text-align: left;
              width: 100%;
              padding-right: 15px;
              box-sizing: border-box;
              position: relative;
              z-index: 2;
          }

          .sig-valid-text {
              font-size: 12px;
              font-weight: bold;
          }

          .sig-info-line {
              /* Ngăn việc bẻ đôi một từ ngữ khi xuống hàng */
              word-break: keep-all !important; 
              word-wrap: break-word !important;
              white-space: normal !important;
              line-height: 1.4;
          }

          .sig-status {
              position: absolute;
              right: 8px;
              top: 50%;
              transform: translateY(-50%);
              width: 70px; /* Thu nhỏ quy mô dấu tick chìm xuống 70px */
              height: 70px;
              display: flex;
              align-items: center;
              justify-content: center;
              z-index: 1;
              pointer-events: none;
              opacity: 0.15;
          }

          .sig-status svg {
              width: 100%;
              height: 100%;
              filter: drop-shadow(1px 1px 2px rgba(0, 0, 0, 0.05));
          }
        </style>
      </head>
      <body>
        <div class="header-container">
          <div class="clinic-logo-info">
            <h1 class="clinic-name">NHA KHOA THIÊN PHÚC</h1>
            <p class="clinic-info">Tổ 25, Khu phố Phước Kiểng, Phường Nhơn Trạch, TP. Đồng Nai</p>
            <p class="clinic-info">Hotline: 0326.691.112</p>
          </div>
          <div class="receipt-title-box">
            <h3>PHIẾU HOÁ ĐƠN</h3>
            <p>Số phiếu: ${this.examination.exM_CODE || ''}</p>
            <p>Ngày in: ${todayStr}</p>
          </div>
        </div>

        <div class="section-title">Thông tin bệnh nhân</div>
        <div class="info-grid">
          <div class="info-item"><span>Họ và tên:</span> <strong>${this.patientInfo.cuS_NAME}</strong></div>
          <div class="info-item"><span>Số điện thoại:</span> <strong>${this.formatPhoneNumber(this.patientInfo.cuS_PHONE)}</strong></div>
          <div class="info-item"><span>Mã BN:</span> <strong>${this.patientInfo.cuS_CODE}</strong></div>
          <div class="info-item"><span>Địa chỉ:</span> <strong>${this.patientInfo.cuS_ADDRESS_FULL || 'Chưa cập nhật'}</strong></div>
        </div>

        <div class="section-title">Chi tiết dịch vụ điều trị</div>
        <table class="print-table">
          <thead>
            <tr>
              <th style="width: 5%" class="cell-center">STT</th>
              <th style="width: 35%">Tên dịch vụ / Chi tiết</th>
              <th style="width: 12%" class="cell-center">Răng</th>
              <th style="width: 8%" class="cell-center">SL</th>
              <th style="width: 13%" class="cell-end">Đơn giá gốc</th>
              <th style="width: 12%" class="cell-end">Giá sau giảm</th>
              <th style="width: 15%" class="cell-end">Thành tiền</th>
            </tr>
          </thead>
          <tbody>
`;

    this.treatmentDetails.forEach((item: any, index: number) => {
      let warrantyStr = '';
      if (item.tD_HAS_WARRANTY && item.tD_WARRANTY_EXPIRED_DATE) {
        const wDate = new Date(item.tD_WARRANTY_EXPIRED_DATE).toLocaleDateString('vi-VN');
        warrantyStr = `<br><span style="font-size: 10px; color: #b49352; font-weight: bold;">[BH đến: ${wDate}]</span>`;
      }

      const qty = item.tD_QUANTITY || 1;
      const priceAfterDiscount = (item.tD_FINAL_PRICE || 0) / qty;

      // =======================================================
      // LOGIC BIỆN LUẬN RĂNG - FIX TRƯỜNG HỢP DƯ DẤU PHẨY CUỐI CHUỖI
      // =======================================================
      let toothValue = (item.tD_TOOTH_NUMBER || '-').trim();

      if (toothValue !== '-' && toothValue !== '') {
        // Bóc tách mảng, loại bỏ hoàn toàn các phần tử rỗng do dấu phẩy thừa tạo nên
        const toothArray = toothValue.split(',')
          .map(t => t.trim())
          .filter(Boolean) // Loại bỏ chuỗi rỗng do dấu phẩy cuối
          .map(t => parseInt(t, 10))
          .filter(t => !isNaN(t));

        // Định nghĩa danh sách răng chuẩn cho Hàm Trên và Hàm Dưới theo hệ FDI
        const upperTeeth = [18, 17, 16, 15, 14, 13, 12, 11, 21, 22, 23, 24, 25, 26, 27, 28];
        const lowerTeeth = [48, 47, 46, 45, 44, 43, 42, 41, 31, 32, 33, 34, 35, 36, 37, 38];

        // Kiểm tra bao phủ
        const hasAllUpper = upperTeeth.every(t => toothArray.includes(t));
        const hasAllLower = lowerTeeth.every(t => toothArray.includes(t));

        // Lọc danh sách thực tế khớp trong từng hàm
        const selectedUpper = toothArray.filter(t => upperTeeth.includes(t));
        const selectedLower = toothArray.filter(t => lowerTeeth.includes(t));

        if (hasAllUpper && hasAllLower) {
          toothValue = 'Toàn hàm';
        }
        // Biện luận cho trọn vẹn Hàm Trên (Không có răng Hàm Dưới)
        else if (hasAllUpper && selectedLower.length === 0) {
          toothValue = 'Hàm trên';
        }
        // Biện luận cho trọn vẹn Hàm Dưới (Không có răng Hàm Trên)
        else if (hasAllLower && selectedUpper.length === 0) {
          toothValue = 'Hàm dưới';
        }
        // TRƯỜNG HỢP KHÔNG GIỚI HẠN: Làm trọn 1 hàm và dư bất kỳ răng nào của hàm kia
        else if (hasAllUpper && selectedLower.length > 0) {
          toothValue = `Hàm trên + R${selectedLower.sort((a, b) => a - b).join(', ')}`;
        }
        else if (hasAllLower && selectedUpper.length > 0) {
          toothValue = `Hàm dưới + R${selectedUpper.sort((a, b) => a - b).join(', ')}`;
        }
        // Biện luận thiếu răng diện rộng (Hàm trên thiếu vài răng)
        else if (selectedUpper.length >= 12 && !hasAllUpper && selectedLower.length === 0) {
          const missingUpper = upperTeeth.filter(t => !toothArray.includes(t));
          toothValue = `Hàm trên (trừ R${missingUpper.join(', ')})`;
        }
        // Biện luận thiếu răng diện rộng (Hàm dưới thiếu vài răng)
        else if (selectedLower.length >= 12 && !hasAllLower && selectedUpper.length === 0) {
          const missingLower = lowerTeeth.filter(t => !toothArray.includes(t));
          toothValue = `Hàm dưới (trừ R${missingLower.join(', ')})`;
        }
        // Các trường hợp lỡ cỡ khác: Sắp xếp tăng dần
        else {
          toothValue = toothArray.sort((a, b) => a - b).join(', ');
        }
      }

      // Tối ưu font hiển thị trên khổ giấy A5


      const isTextTooth = /[a-zA-Z]/.test(toothValue);
      const toothStyle = isTextTooth
        ? 'font-weight: bold; color: #0f172a; font-size: 11px; line-height: 1.2;'
        : 'font-weight: bold; color: #4f46e5; font-size: 12px;';

      htmlContent += `
        <tr>
          <td class="cell-center">${index + 1}</td>
          <td>
            <div style="font-weight: bold; color: #0f172a; font-size: 12px;">${item.srV_NAME || ''}</div>
            ${warrantyStr}
          </td>
          <td class="cell-center" style="${toothStyle}">${toothValue}</td>
          <td class="cell-center">${qty}</td>
          <td class="cell-end">${this.formatMoney(item.tD_UNIT_PRICE)}</td>
          <td class="cell-end" style="color: #16a34a; font-weight: bold;">${this.formatMoney(priceAfterDiscount)}</td>
          <td class="cell-end" style="font-weight: bold;">${this.formatMoney(item.tD_FINAL_PRICE)}</td>
        </tr>
      `;
    });
    const serviceDiscountOnly = (this.examination.exM_TOTAL_DISCOUNT || 0) - (this.globalDiscountValue || 0);
    htmlContent += `
          </tbody>
        </table>

        <div class="summary-container">
          <div class="summary-box">
            <div class="summary-line">
              <span>Tổng chưa giảm:</span>
              <span>${this.formatMoney(this.totalRawBeforeDiscount)} đ</span>
            </div>
           <div class="summary-line">
              <span>Tổng giá giảm (dịch vụ):</span>
              <span style="color: #dc2626;">- ${this.formatMoney(serviceDiscountOnly)} đ</span>
            </div>
            <div class="summary-line">
              <span>Giảm thêm:</span>
              <span style="color: #ea580c; font-weight: bold;">- ${this.formatMoney(this.globalDiscountValue || 0)} đ</span>
            </div>
            <div class="summary-line grand-total">
              <span>TỔNG HOÁ ĐƠN:</span>
              <span style="color: #4f46e5;">${this.formatMoney(this.examination.exM_FINAL_AMOUNT)} đ</span>
            </div>
          </div>
        </div>

        <div class="print-footer-signatures-two-cols">
            
            <div class="sig-col">
                <span class="sig-title">Người lập phiếu</span>
                <span class="sig-sub">(Ký số điện tử)</span>

                <div class="digital-signature-box">
                    <div class="sig-content">
                        <div class="sig-valid-text">Signature Valid</div>
                        <div class="sig-info-line">Ký bởi: CÔNG TY TNHH PHÒNG KHÁM CHUYÊN KHOA RĂNG HÀM MẶT THIÊN PHÚC</div>
                        <div class="sig-info-line">Ký ngày: ${todayStr}</div>
                    </div>
                    
                    <div class="sig-status">
                        <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                            <path d="M9 16.2L4.8 12l-1.4 1.4L9 19 21 7l-1.4-1.4L9 16.2z" fill="#10b981"/>
                        </svg>
                    </div>
                </div>
            </div>

            <div class="sig-col">
                <span class="sig-title">Bệnh nhân / Khách hàng</span>
                <p class="sig-sub">(Ký, họ tên)</p>
                <div class="customer-sig-zone"></div>
                <span class="fw-bold text-dark small">
                    ${this.patientInfo.cuS_NAME}
                </span>
            </div>

        </div>

      </body>
      </html>
    `;

    // 3. Đẩy nội dung vào iframe và kích hoạt lệnh in
    doc.open();
    doc.write(htmlContent);
    doc.close();

    setTimeout(() => {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    }, 250);
  }
  formatPhoneNumber(phone: string | null | undefined): string {
    if (!phone) return '-';

    // Loại bỏ toàn bộ khoảng trắng hoặc ký tự đặc biệt nếu có
    const cleanPhone = phone.replace(/\s+/g, '');

    // Nếu là định dạng số điện thoại 10 số tiêu chuẩn Việt Nam
    if (cleanPhone.length === 10) {
      return cleanPhone.replace(/(\d{4})(\d{3})(\d{3})/, '$1.$2.$3');
    }

    // Nếu số điện thoại 11 số cũ
    if (cleanPhone.length === 11) {
      return cleanPhone.replace(/(\d{4})(\d{4})(\d{3})/, '$1.$2.$3');
    }

    return cleanPhone;
  }

  private formatMoney(value: number): string {
    return this._currencyPipe.transform(value, 'VND', '', '1.0-0') || '0';
  }

  private parseFormattedNumber(value: string | number): number {
    if (value === null || value === undefined) return 0;
    if (typeof value === 'number') return value;

    // Xóa tất cả dấu phẩy trong chuỗi định dạng xxx,xxx,xxx
    const cleanString = value.toString().replace(/,/g, '');
    const parsed = parseInt(cleanString, 10);

    return isNaN(parsed) ? 0 : parsed;
  }
  private mergeSelectedTeeth(newTeeth: number[]): void {
    if (!this.selectedRowForTooth) return;

    const currentTeeth = this.selectedRowForTooth.tD_TOOTH_NUMBER
      ? this.selectedRowForTooth.tD_TOOTH_NUMBER.split(',').map(t => parseInt(t.trim())).filter(t => !isNaN(t))
      : [];

    const resultSet = new Set([...currentTeeth, ...newTeeth]);
    const resultArr = Array.from(resultSet).sort((a, b) => a - b);

    this.selectedRowForTooth.tD_TOOTH_NUMBER = resultArr.map(t => t.toString()).join(', ');

    // CẬP NHẬT: Tự động đồng bộ số lượng dòng theo tổng số răng sau khi chọn hàng loạt
    this.selectedRowForTooth.tD_QUANTITY = resultArr.length > 0 ? resultArr.length : 1;

    // Tính toán lại tài chính dựa trên số lượng mới cập nhật
    this.onQuantityChange(this.selectedRowForTooth);
  }
  private parseToLuxon(dateStr: string | null | undefined): DateTime {
    if (!dateStr) return DateTime.local();

    // Loại bỏ khoảng trắng thừa ở 2 đầu chuỗi nếu có
    const cleanStr = dateStr.trim();

    // TRƯỜNG HỢP: Chuỗi có dạng "06/01/2026 00:00:00"
    if (cleanStr.includes('/')) {
      // Nếu hệ thống của bạn quy định: Ngày trước Tháng sau (dd/MM/yyyy)
      let parsed = DateTime.fromFormat(cleanStr, 'dd/MM/yyyy HH:mm:ss');
      if (parsed.isValid) return parsed;

      // Dự phòng nếu DB trả về dạng Tháng trước Ngày sau (MM/dd/yyyy)
      parsed = DateTime.fromFormat(cleanStr, 'MM/dd/yyyy HH:mm:ss');
      if (parsed.isValid) return parsed;
    }

    // TRƯỜNG HỢP: Chuỗi có dấu gạch ngang "2026-06-01 00:00:00" hoặc chuẩn ISO
    if (cleanStr.includes('-')) {
      let parsed = DateTime.fromFormat(cleanStr, 'yyyy-MM-dd HH:mm:ss');
      if (parsed.isValid) return parsed;

      parsed = DateTime.fromISO(cleanStr);
      if (parsed.isValid) return parsed;
    }

    // Fallback ngày hiện tại nếu chuỗi hoàn toàn lỗi
    return DateTime.local();
  }

}
