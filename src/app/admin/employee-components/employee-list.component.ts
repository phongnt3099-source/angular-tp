import { Component, HostListener, Injector, OnInit, ViewChild } from '@angular/core';
import { LazyLoadEvent } from '@node_modules/primeng/api';
import { appModuleAnimation } from '@shared/animations/routerTransition';
import { AppComponentBase } from '@shared/common/app-component-base';
import { CM_EMPLOYEE_ENTITY, UserRoleDto, CommonLookupServiceProxy, CreateOrUpdateUserInput, EmployeeServiceProxy, GetRolesInput, RoleListDto, RoleServiceProxy, UserServiceProxy } from '@shared/service-proxies/service-proxies';
import * as moment from 'moment';
import { Paginator } from 'primeng/paginator';
import { finalize } from 'rxjs/operators';
import {
  OrganizationUnitsTreeComponent,
} from '../shared/organization-unit-tree.component';
import { map as _map, filter as _filter } from 'lodash-es';
import { ChangeDetectorRef } from '@angular/core';
import { EntityDtoOfInt64 } from '@shared/service-proxies/service-proxies';
import { delay } from 'rxjs/operators';

@Component({
  templateUrl: './employee-list.component.html',
  styleUrls: ['./employee-list.component.scss'],
  animations: [appModuleAnimation()],
})
export class EmployeeListComponent extends AppComponentBase implements OnInit {
  @ViewChild('paginator', { static: true }) paginator!: Paginator;
  @ViewChild('organizationUnitTree') organizationUnitTree: OrganizationUnitsTreeComponent;
  employeeList: any[] = []; // Chuyển sang dạng any[] để map động thuộc tính mở rộng (isSynced) linh hoạt
  isDrawerOpen = false;
  isEditMode = false;
  wards: any[] = [];
  provinces: any[] = [];
  selectedCity: string | undefined;
  selectedWard: string | undefined;
  isLoad = false;
  roles: RoleListDto[] = [];
  roleUser: UserRoleDto[] = [];
  saving = false;
  selectedRoleIds: any[] = [];
  isSendingFaceLink = false;

  filterInput = new CM_EMPLOYEE_ENTITY();
  currentEmp = new CM_EMPLOYEE_ENTITY();

  private latestLoadSeq = 0;
  private searchDebounceTimer: any = null;
  viewMode: 'card' | 'table' = 'table';
  private isManualViewMode = false;

  constructor(
    injector: Injector,
    private _employeeService: EmployeeServiceProxy,
    private _commonLookupService: CommonLookupServiceProxy,
    private _roleService: RoleServiceProxy,
    private _userService: UserServiceProxy,
    private cdr: ChangeDetectorRef
  ) {
    super(injector);
  }

  ngOnInit(): void {
    // Khởi tạo bộ lọc ban đầu chuẩn dữ liệu không lọc; p-table (onLazyLoad) sẽ tự gọi loadData lần đầu
    this.syncViewMode();
    this.filterInput.synC_STATUS = undefined;
    this.loadDropdowns();
  }

  @HostListener('window:resize')
  onWindowResize(): void {
    if (!this.isManualViewMode) {
      this.syncViewMode();
    }
  }

  setViewMode(mode: 'card' | 'table'): void {
    this.isManualViewMode = true;
    this.viewMode = mode;
  }

  private syncViewMode(): void {
    if (typeof window !== 'undefined') {
      this.viewMode = window.innerWidth >= 1280 ? 'table' : 'card';
    }
  }

  onSearchInput(): void {
    if (this.searchDebounceTimer) {
      clearTimeout(this.searchDebounceTimer);
    }
    this.searchDebounceTimer = setTimeout(() => {
      if (this.paginator) {
        this.paginator.first = 0;
      }
      this.loadData();
    }, 250);
  }

  loadData(event?: LazyLoadEvent) {
    const requestSeq = ++this.latestLoadSeq;
    this.primengTableHelper.showLoadingIndicator();

    const skipCount = event && event.first !== undefined
      ? event.first
      : this.primengTableHelper.getSkipCount(this.paginator, event);
    const maxResultCount = event && event.rows !== undefined
      ? event.rows
      : this.primengTableHelper.getMaxResultCount(this.paginator, event);
    this.filterInput.skipCount = skipCount;
    this.filterInput.maxResultCount = maxResultCount || this.primengTableHelper.defaultRecordsCountPerPage || 10;

    this._employeeService.cM_EMPLOYEE_Search(this.filterInput)
      .pipe(finalize(() => {
        if (requestSeq === this.latestLoadSeq) {
          this.primengTableHelper.hideLoadingIndicator();
        }
      })).subscribe({
        next: (res: any) => {
          if (requestSeq !== this.latestLoadSeq) {
            return;
          }
          this.primengTableHelper.totalRecordsCount = res.totalCount;
          this.primengTableHelper.records = (res.items ?? []).map((item: any) => {
            let roleNames = '';

            if (item.emP_ROLE) {
              try {
                const roles = typeof item.emP_ROLE === 'string'
                  ? JSON.parse(item.emP_ROLE)
                  : item.emP_ROLE;

                if (Array.isArray(roles)) {
                  roleNames = roles.map(r => r.Value).filter(Boolean).join(', ');
                }
              } catch {
                roleNames = '';
              }
            }
            return {
              ...item,
              emP_ROLE_NAME: roleNames
            };
          });
          this.primengTableHelper.hideLoadingIndicator();
          this.cdr.detectChanges();
        },
        error: () => {
          if (requestSeq === this.latestLoadSeq) {
            this.notify.error('Lỗi tải dữ liệu nhân sự trên hệ thống');
          }
        }
      });
  }

  // Tự sinh Username không dấu chuẩn quy tắc: Nguyễn Hữu Tài -> tainh
  onNameChange(name: string): string {
    if (!name) {
      return '';
    }

    const unsigned = this.removeVietnameseTones(name.toLowerCase().trim());
    const parts = unsigned.split(/\s+/).filter(Boolean);

    if (parts.length > 1) {
      const mainName = parts[parts.length - 1]; // Tên chính (vd: phong)
      const initials = parts.slice(0, parts.length - 1).map(p => p.charAt(0)).join(''); // Họ + đệm (vd: nt)
      return mainName + initials; // Kết quả: ntphong
    }

    return unsigned; // Trường hợp chỉ có 1 từ (vd: phong)
  }

  removeVietnameseTones(str: string) {
    return str.normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd').replace(/Đ/g, 'D');
  }

  getInitials(name: string): string {
    if (!name) return 'NV';
    const tokens = name.trim().split(/\s+/);
    return tokens.length > 1 ? (tokens[0][0] + tokens[tokens.length - 1][0]).toUpperCase() : tokens[0][0].toUpperCase();
  }

  formatPhoneNumber(phone?: string): string {
    if (!phone) return '-';
    const digits = phone.replace(/\D/g, '');
    if (digits.length === 10) {
      return `${digits.slice(0, 4)}.${digits.slice(4, 7)}.${digits.slice(7, 10)}`;
    }
    if (digits.length === 11) {
      return `${digits.slice(0, 4)}.${digits.slice(4, 7)}.${digits.slice(7, 11)}`;
    }
    return phone.trim();
  }

  openDrawer(emp: any) {
    this.isDrawerOpen = true;
    this.cdr.detectChanges();
    this.currentEmp = new CM_EMPLOYEE_ENTITY();
    this.selectedRoleIds = new Array<number>();
    this.roleUser = (this.roles || []).map((role: any) => ({
      roleId: role.id,
      roleName: role.name,
      roleDisplayName: role.displayName,
      isAssigned: false,
      inheritedFromOrganizationUnit: false
    } as UserRoleDto));

    if (emp) {
      this.isEditMode = true;
      // Khởi tạo bản sao chỉnh sửa để tránh ghi đè trực tiếp lên bảng lưới khi chưa bấm lưu
      this.selectedCity = emp.emP_CITY;
      this.onCityChange(emp.emP_CITY); // Load danh sách phường/xã khi mở drawer chỉnh sửa
      this.selectedWard = emp.emP_WARD;
      this.currentEmp = {
        ...emp,
        // Xử lý chuyển đổi định dạng ngày tháng tương thích với thẻ input[type="date"]
        emP_DOB: emp.emP_DOB ? moment(emp.emP_DOB).format('YYYY-MM-DD') : '',
        iS_CREATE_USER: emp.iS_CREATE_USER || false,
        email: emp.email || '',
        alloW_DIGITAL_SIGN: !!emp.alloW_DIGITAL_SIGN
      };
      if (this.currentEmp.userid) {
        const empRoleList = JSON.parse(this.currentEmp.emP_ROLE || '[]');
        this.roleUser = []
        this._userService.getUserForEdit(emp.userid).subscribe((userResult) => {
          this.roleUser = userResult.roles;
        });
        this.selectedRoleIds = empRoleList.map((item: any) => item.ID);
      }
    } else {
      this.isEditMode = false;
      this.currentEmp.emP_GENDER = undefined;
      this.currentEmp.iS_CREATE_USER = false;
      this.currentEmp.useR_NAME = '';
      this.currentEmp.emP_DOB = null;
      this.currentEmp.alloW_DIGITAL_SIGN = false;
    }
  }

  getRoleDisplayName(roleId: number): string {
    const found = (this.roleUser || []).find(r => (r.roleId) === roleId);
    return found ? (found.roleDisplayName) : '';
  }

  closeDrawer() {
    this.isDrawerOpen = false;
    this.cdr.detectChanges();
    this.selectedCity = undefined;
    this.selectedWard = undefined;
  }

  openSyncQuick(emp: CM_EMPLOYEE_ENTITY) {
    this.openDrawer(emp);
    this.currentEmp.iS_CREATE_USER = true;
  }

  onMultiSelectShow(event: any) {
    const panel = event.container;
    const target = event.bindingContainer ? event.bindingContainer.el.nativeElement : null;

    if (panel && target) {
      const targetRect = target.getBoundingClientRect();
      const panelHeight = panel.offsetHeight;
      const windowHeight = window.innerHeight;

      // Nếu khoảng trống phía dưới không đủ và phía trên rộng hơn thì lật lên trên
      if (targetRect.bottom + panelHeight > windowHeight && targetRect.top > panelHeight) {
        panel.style.top = `${targetRect.top - panelHeight - 4}px`;
      }

      // Đồng bộ chiều rộng panel bằng đúng chiều rộng của input
      panel.style.width = `${targetRect.width}px`;
    }
  }

  onCityChange(cityCode: any) {
    if (cityCode) {
      this.wards = [];
      this.selectedWard = '';
      this._commonLookupService.cM_ALLCODE_DROPDOWNLIST('WARD', cityCode).subscribe((res) => {
        this.wards = res;
      });
    } else if (!this.isLoad) {
      this.wards = [];
      this.selectedWard = '';
    }
  }

  deleteEmployee(id: string) {
    this.message.confirm(
      `Bạn có chắc chắn muốn ngừng hoạt động nhân sự [${id}] trên hệ thống?`,
      'Xác nhận xóa dữ liệu',
      (isConfirmed) => {
        if (isConfirmed) {
          this._employeeService.cM_EMPLOYEE_Del(id, this.appSession.user.userName.toString()).subscribe({
            next: (res: any) => {
              if (res.result === '0') {
                this.notify.success('Xóa hồ sơ nhân sự thành công');
                this.loadData();
              } else {
                this.message.error(`Lỗi xóa: ${res.errorDesc}`);
              }
            },
            error: (err) => console.error('Lỗi kết nối xóa mềm dữ liệu', err)
          });
        }
      }
    );
  }



  saveData() {
    if (!this.currentEmp.email && this.currentEmp.iS_CREATE_USER) {
      this.message.error('Vui lòng nhập email để kích hoạt tài khoản người dùng');
      return;
    }
    if (!this.currentEmp.emP_NAME) {
      this.message.error('Vui lòng nhập tên nhân sự');
      return;
    }
    this.saving = true;
    this.currentEmp.emP_DOB = this.currentEmp.emP_DOB ? moment(this.currentEmp.emP_DOB).format('YYYY-MM-DD') : null;
    this.currentEmp.makeR_ID = this.appSession.user.userName.toString();
    this.currentEmp.emP_WARD = this.selectedWard;
    this.currentEmp.emP_CITY = this.selectedCity;
    this.currentEmp.useR_NAME = this.onNameChange(this.currentEmp.emP_NAME);

    if (!this.currentEmp.iS_CREATE_USER) {
      this.currentEmp.alloW_DIGITAL_SIGN = false;
    } else {
      this.currentEmp.alloW_DIGITAL_SIGN = !!this.currentEmp.alloW_DIGITAL_SIGN;
    }

    if (this.isEditMode) {
      this._employeeService.cM_EMPLOYEE_Upd(this.currentEmp).subscribe({
        next: (res: any) => {
          if (res.result == '1') {
            if (this.currentEmp.iS_CREATE_USER && this.currentEmp.useR_NAME) {
              this.createUserAccount(() => {
                this.notify.success('Cập nhật nhân sự và tài khoản thành công');
                this.closeDrawer();
                this.loadData();
              });
            }
          } else {
            this.message.error(`Cảnh báo: ${res.errorDesc}`);
          }
        },
        error: (err) => console.error('Lỗi kết nối API Update', err)
      });
    } else {
      this._employeeService.cM_EMPLOYEE_Ins(this.currentEmp).subscribe({
        next: (res: any) => {
          if (res.result === '1') {
            if (this.currentEmp.iS_CREATE_USER && res.errorDesc) {
              this.currentEmp.useR_NAME = res.errorDesc; // Lấy username được tạo từ API trả về
              if (this.currentEmp.useR_NAME) {
                this.createUserAccount(() => {
                  this.notify.success('Thêm mới nhân sự và kích hoạt tài khoản thành công');
                  this.closeDrawer();
                  this.loadData();
                });
              }
            } else {
              this.notify.success('Thêm mới nhân sự thành công');
              this.closeDrawer();
              this.loadData();
            }
          } else {
            this.message.error(`Cảnh báo: ${res.errorDesc}`);
          }
        },
        error: (err) => console.error('Lỗi kết nối API Insert', err)
      });
    }
  }

  resendFaceRegistrationEmail(): void {
    if (!this.currentEmp.useR_NAME) {
      this.notify.warn(this.l('Vui lòng lưu thông tin nhân viên trước khi gửi liên kết Face ID.'));
      return;
    }

    if (!this.currentEmp.email) {
      this.notify.warn(this.l('Nhân viên chưa có địa chỉ email để nhận liên kết.'));
      return;
    }

    this.message.confirm(
      this.l('Hệ thống sẽ gửi email chứa liên kết đăng ký lại khuôn mặt đến địa chỉ {0}?', this.currentEmp.email),
      this.l('Xác nhận gửi lại Face ID'),
      (isConfirmed) => {
        if (isConfirmed) {
          this.isSendingFaceLink = true;
          const input = new EntityDtoOfInt64();
          input.id = Number(this.currentEmp.userid);
          // Gọi API SendFaceRegistrationLinkAsync trong UserAppService
          this._userService.sendFaceRegistrationLink(input)
            .pipe(finalize(() => (this.isSendingFaceLink = false)))
            .subscribe({
              next: () => {
                this.notify.success(this.l('Đã gửi email liên kết đăng ký khuôn mặt thành công.'));
              },
              error: (err) => {
                this.message.error(err.message || this.l('Không thể gửi liên kết lúc này. Vui lòng thử lại sau.'));
              }
            });
        }
      }
    );
  }

  private loadDropdowns(): void {
    this._roleService.getRoles(new GetRolesInput({ permissions: [] })).subscribe((result) => {
      this.roles = result.items;
    });
    this._commonLookupService.cM_ALLCODE_DROPDOWNLIST('PROVINCE', 'CITY_PROVINCE').subscribe(res => this.provinces = res);
    this._commonLookupService.cM_ALLCODE_DROPDOWNLIST('WARD', this.selectedCity).subscribe(res => {
      this.wards = res;
      this.isLoad = false;
    });
  }
  private createUserAccount(callback?: () => void): void {
    const input = new CreateOrUpdateUserInput();

    const fullName = this.currentEmp.emP_NAME.trim();
    const lastSpaceIndex = fullName.lastIndexOf(' ');

    if (lastSpaceIndex !== -1) {
      input.user.name = fullName.substring(lastSpaceIndex + 1); // "A"
      input.user.surname = fullName.substring(0, lastSpaceIndex); // "Nguyễn Văn"
    } else {
      input.user.name = fullName;
      input.user.surname = '';
    }
    if (!this.currentEmp.userid) {
      input.user.userName = this.currentEmp.useR_NAME?.trim() || '';
      input.user.emailAddress = this.currentEmp.email ?? '';
      input.user.phoneNumber = this.currentEmp.emP_PHONE ?? '';
      input.setRandomPassword = true;
      input.sendActivationEmail = true;
      input.user.isActive = true;
      input.user.shouldChangePasswordOnNextLogin = true;
    }
    else {
      input.user.id = this.currentEmp.userid;

      input.user.userName = this.currentEmp.useR_NAME?.trim() || '';
      input.user.emailAddress = this.currentEmp.email ?? '';
      input.user.phoneNumber = this.currentEmp.emP_PHONE ?? '';
      input.setRandomPassword = false;
      input.sendActivationEmail = false;
      input.user.isActive = true;
      input.user.shouldChangePasswordOnNextLogin = false;
      input.user.isLockoutEnabled = true;
    }

    input.assignedRoleNames = Array.from(
      new Set(
        (this.selectedRoleIds || [])
          .map((roleId) => this.roles.find((r) => r.id === roleId)?.name || '')
          .filter((roleName) => roleName.trim() !== '')
      )
    );
    input.organizationUnits = this.organizationUnitTree?.getSelectedOrganizationIds() || [];

    this._userService
      .createOrUpdateUser(input)
      .pipe(
        finalize(() => {
        })
      )
      .subscribe({
        next: () => {
          this.notify.success('Tạo tài khoản người dùng thành công');
          if (callback) {
            callback();
          }
        },
        error: (err) => {
          console.error('Lỗi khi tạo tài khoản user', err);
        }
      });
  }
}