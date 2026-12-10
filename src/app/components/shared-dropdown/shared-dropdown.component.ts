import {
  Component, Input, Output, EventEmitter, ElementRef,
  ViewChild, OnDestroy, HostListener
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

@Component({
  selector: 'app-dropdown',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div [class]="'tp-dropdown ' + customClass"
         [class.is-disabled]="disable">

      <div #triggerRef
           class="tp-select-trigger"
           [class.active]="isOpen && !disable"
           (click)="toggle()">
        @if (showAllOption && isAllSelected) {
          <span class="tp-all-selected-badge">
            <span class="all-badge-icon-box">
              <i [class]="allOptionIcon"></i>
            </span>
            <span class="all-badge-text">{{ allOptionLabel }}</span>
          </span>
        } @else {
          <span [class.tp-placeholder]="!getDisplayLabel()">
            {{ getDisplayLabel() || placeholder }}
          </span>
        }
        <i class="fas fa-chevron-down arrow" [class.rotate]="isOpen"></i>
      </div>

      @if (isOpen) {
        <div class="tp-dropdown-panel"
             [class.panel-fixed]="useFixedPanel"
             [style.top.px]="useFixedPanel ? panelTop : null"
             [style.left.px]="useFixedPanel ? panelLeft : null"
             [style.width.px]="useFixedPanel ? panelWidth : null">

          <div class="search-sticky">
            <input
              #searchInput
              type="text"
              class="search-control"
              placeholder="Tìm nhanh..."
              [(ngModel)]="filterText"
              (ngModelChange)="onSearchInput($event)"
              (click)="$event.stopPropagation()"
            >
          </div>

          <div class="options-container">
            @if (loading) {
              <div class="dropdown-loading-state text-center py-3 text-muted">
                <i class="fas fa-spinner fa-spin me-2"></i>
                <span>Đang tìm kiếm...</span>
              </div>
            } @else {
              @if (showAllOption && shouldShowAllOption) {
                <div class="option-item option-item-all"
                     [class.selected]="isAllSelected"
                     (click)="selectAll()">
                  <div class="option-all-left">
                    <span class="option-all-icon-box" [class.selected]="isAllSelected">
                      <i [class]="allOptionIcon"></i>
                    </span>
                    <span class="option-all-label">{{ allOptionLabel }}</span>
                  </div>
                  <div class="option-all-right">
                    @if (allOptionTag) {
                      <span class="option-all-pill">{{ allOptionTag }}</span>
                    }
                    @if (isAllSelected) {
                      <i class="fas fa-check check-icon"></i>
                    }
                  </div>
                </div>
                <div class="option-divider"></div>
              }

              @for (item of filteredList; track item[valueField]) {
                <div class="option-item"
                     [class.selected]="isItemSelected(item)"
                     (click)="select(item)">
                  <span class="option-item-text">{{ getLabel(item) }}</span>
                  @if (isItemSelected(item)) {
                    <i class="fas fa-check check-icon"></i>
                  }
                </div>
              }
              @if (filteredList.length === 0 && (!showAllOption || !shouldShowAllOption)) {
                <div class="no-data">Không tìm thấy dữ liệu</div>
              }
            }
          </div>
        </div>
      }
    </div>
  `,
  styleUrl: './shared-dropdown.component.css'
})
export class SharedDropdownComponent implements OnDestroy {
  @Input() dataList: any[] = [];
  @Input() labelField: string = 'name';
  @Input() valueField = 'id';
  @Input() placeholder = '';
  @Input() disable: boolean = false;
  @Input() customClass: string = '';
  @Input() loading: boolean = false;

  /**
   * ✅ Bật chế độ "escape overflow".
   * - false (mặc định): panel dùng position: absolute → dropdown nằm trong flow bình thường.
   * - true: panel dùng position: fixed → thoát khỏi overflow của mọi container cha
   *         (dùng cho dropdown nằm trong sidebar/panel có overflow: auto/hidden).
   */
  @Input() useFixedPanel: boolean = false;

  @Input() selectedValue: any = '';
  @Output() selectedValueChange = new EventEmitter<any>();
  @Output() onSearch = new EventEmitter<string>();

  /**
   * ✅ Tính năng Tuỳ chọn "Tất cả" (All Option) - Tương thích ngược 100%
   * - showAllOption: Bật/tắt tuỳ chọn "Tất cả" (Mặc định: false -> không ảnh hưởng các dropdown hiện có).
   * - allOptionLabel: Nhãn hiển thị cho option "Tất cả" (Mặc định: 'Tất cả').
   * - allOptionValue: Giá trị gán khi chọn "Tất cả" (Mặc định: '').
   * - allOptionTag: Huy hiệu phụ hiển thị bên phải mục (Mặc định: 'Toàn bộ', để rỗng nếu không muốn hiển thị).
   * - allOptionIcon: Icon FontAwesome hiển thị cho mục "Tất cả" (Mặc định: 'fa-solid fa-layer-group').
   */
  @Input() showAllOption: boolean = false;
  @Input() allOptionLabel: string = 'Tất cả';
  @Input() allOptionValue: any = '';
  @Input() allOptionTag: string = 'Toàn bộ';
  @Input() allOptionIcon: string = 'fa-solid fa-layer-group';
  @Output() onSelectAll = new EventEmitter<void>();

  @ViewChild('searchInput') searchInput!: ElementRef;
  @ViewChild('triggerRef') triggerRef!: ElementRef;

  isOpen = false;
  filterText = '';

  // ✅ Tọa độ panel (chỉ dùng khi useFixedPanel = true)
  panelTop = 0;
  panelLeft = 0;
  panelWidth = 0;

  private scrollCleanup?: () => void;

  constructor(private elementRef: ElementRef) {}

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent) {
    if (!this.isOpen) return;
    if (!this.elementRef.nativeElement.contains(event.target)) {
      this.isOpen = false;
      this.removeScrollListener();
    }
  }

  private get hasSearchListener(): boolean {
    return !!(this.onSearch.observed ||
             (this.onSearch.observers && this.onSearch.observers.length > 0));
  }

  get isAllSelected(): boolean {
    if (!this.showAllOption) return false;
    if (this.selectedValue === this.allOptionValue) return true;
    if ((this.selectedValue === '' || this.selectedValue === null || this.selectedValue === undefined) &&
        (this.allOptionValue === '' || this.allOptionValue === null || this.allOptionValue === undefined)) {
      return true;
    }
    if (this.selectedValue !== null && this.selectedValue !== undefined &&
        this.allOptionValue !== null && this.allOptionValue !== undefined &&
        this.selectedValue == this.allOptionValue) {
      return true;
    }
    return false;
  }

  get shouldShowAllOption(): boolean {
    if (!this.showAllOption) return false;
    if (!this.filterText) return true;
    const query = this.filterText.trim().toLowerCase();
    const label = (this.allOptionLabel || '').toLowerCase();
    return label.includes(query) ||
           'tất cả'.includes(query) ||
           'tat ca'.includes(query) ||
           'all'.includes(query);
  }

  get filteredList() {
    if (!this.dataList) return [];
    if (this.hasSearchListener) return this.dataList;
    if (!this.filterText) return this.dataList;
    return this.dataList.filter(item =>
      this.getLabel(item).toLowerCase().includes(this.filterText.toLowerCase())
    );
  }

  isItemSelected(item: any): boolean {
    if (!item || this.selectedValue === null || this.selectedValue === undefined) return false;
    if (this.showAllOption && this.isAllSelected) return false;
    return item[this.valueField] === this.selectedValue || item[this.valueField] == this.selectedValue;
  }

  onSearchInput(text: string) {
    if (this.hasSearchListener) this.onSearch.emit(text);
  }

  toggle() {
    if (this.disable) return;
    this.isOpen = !this.isOpen;

    if (this.isOpen) {
      this.filterText = '';

      if (this.useFixedPanel) {
        // ✅ CHẾ ĐỘ FIXED: tính tọa độ + đăng ký scroll listener
        setTimeout(() => {
          this.updatePanelPosition();
          this.searchInput?.nativeElement?.focus();
        }, 50);

        const scrollHandler = () => this.updatePanelPosition();
        window.addEventListener('scroll', scrollHandler, true);
        window.addEventListener('resize', scrollHandler);

        this.scrollCleanup = () => {
          window.removeEventListener('scroll', scrollHandler, true);
          window.removeEventListener('resize', scrollHandler);
        };
      } else {
        // ✅ CHẾ ĐỘ ABSOLUTE bình thường: chỉ focus input
        setTimeout(() => {
          this.searchInput?.nativeElement?.focus();
        }, 0);
      }
    } else {
      this.removeScrollListener();
    }
  }

  private updatePanelPosition() {
    const el = this.triggerRef?.nativeElement as HTMLElement | undefined;
    if (!el) return;

    const rect = el.getBoundingClientRect();
    const estimatedPanelHeight = 260;
    const actualWidth = Math.min(rect.width, window.innerWidth - 20);

    // Tính vị trí cơ bản (dưới trigger)
    this.panelTop = rect.bottom + 4;
    this.panelWidth = actualWidth;
    this.panelLeft = Math.max(10,
      Math.min(rect.left, window.innerWidth - actualWidth - 10));

    // Lật lên trên nếu panel tràn xuống dưới viewport
    if (rect.bottom + estimatedPanelHeight > window.innerHeight) {
      this.panelTop = Math.max(10, rect.top - estimatedPanelHeight - 4);
    }
  }

  private removeScrollListener() {
    if (this.scrollCleanup) {
      this.scrollCleanup();
      this.scrollCleanup = undefined;
    }
  }

  getLabel(item: any): string {
    if (!item) return '';
    if (this.labelField.includes('|')) {
      const fields = this.labelField.split('|');
      return fields.map(f => item[f] ?? '').filter(v => v !== '').join(' - ');
    }
    return item[this.labelField] ?? '';
  }

  getDisplayLabel(): string {
    if (this.showAllOption && this.isAllSelected) {
      return this.allOptionLabel;
    }
    if (this.selectedValue === undefined ||
        this.selectedValue === null ||
        this.selectedValue === '') return '';
    if (!this.dataList || this.dataList.length === 0) return '';
    const selected = this.dataList.find(i => 
      i[this.valueField] === this.selectedValue || i[this.valueField] == this.selectedValue
    );
    return selected ? this.getLabel(selected) : '';
  }

  select(item: any) {
    if (this.disable) return;
    this.selectedValue = item[this.valueField];
    this.selectedValueChange.emit(this.selectedValue);
    this.isOpen = false;
    this.removeScrollListener();
  }

  selectAll() {
    if (this.disable) return;
    this.selectedValue = this.allOptionValue;
    this.selectedValueChange.emit(this.selectedValue);
    this.onSelectAll.emit();
    this.isOpen = false;
    this.removeScrollListener();
  }

  ngOnDestroy() {
    this.removeScrollListener();
  }
}