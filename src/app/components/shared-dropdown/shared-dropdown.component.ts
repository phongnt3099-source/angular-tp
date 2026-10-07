import {
  Component, Input, Output, EventEmitter, ElementRef,
  ViewChild, OnDestroy
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

@Component({
  selector: 'app-dropdown',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div [class]="'tp-dropdown ' + customClass"
         (clickOutside)="isOpen = false"
         [class.is-disabled]="disable">

      <div #triggerRef
           class="tp-select-trigger"
           [class.active]="isOpen && !disable"
           (click)="toggle()">
        <span [class.placeholder]="!getDisplayLabel()">
          {{ getDisplayLabel() || placeholder }}
        </span>
        <i class="fas fa-chevron-down arrow"></i>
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
              @for (item of filteredList; track item[valueField]) {
                <div class="option-item"
                     [class.selected]="item[valueField] === selectedValue"
                     (click)="select(item)">
                  {{ getLabel(item) }}
                  @if (item[valueField] === selectedValue) {
                    <i class="fas fa-check"></i>
                  }
                </div>
              }
              @if (filteredList.length === 0) {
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

  @ViewChild('searchInput') searchInput!: ElementRef;
  @ViewChild('triggerRef') triggerRef!: ElementRef;

  isOpen = false;
  filterText = '';

  // ✅ Tọa độ panel (chỉ dùng khi useFixedPanel = true)
  panelTop = 0;
  panelLeft = 0;
  panelWidth = 0;

  private scrollCleanup?: () => void;

  private get hasSearchListener(): boolean {
    return !!(this.onSearch.observed ||
             (this.onSearch.observers && this.onSearch.observers.length > 0));
  }

  get filteredList() {
    if (!this.dataList) return [];
    if (this.hasSearchListener) return this.dataList;
    if (!this.filterText) return this.dataList;
    return this.dataList.filter(item =>
      this.getLabel(item).toLowerCase().includes(this.filterText.toLowerCase())
    );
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
    const panelMaxWidth = 320;
    const estimatedPanelHeight = 260;

    // Tính vị trí cơ bản (dưới trigger)
    this.panelTop = rect.bottom + 4;
    this.panelLeft = Math.max(10,
      Math.min(rect.left, window.innerWidth - panelMaxWidth - 10));
    this.panelWidth = Math.min(rect.width, window.innerWidth - 20);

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
    if (this.selectedValue === undefined ||
        this.selectedValue === null ||
        this.selectedValue === '') return '';
    if (!this.dataList || this.dataList.length === 0) return '';
    const selected = this.dataList.find(i => i[this.valueField] === this.selectedValue);
    return selected ? this.getLabel(selected) : '';
  }

  select(item: any) {
    if (this.disable) return;
    this.selectedValue = item[this.valueField];
    this.selectedValueChange.emit(this.selectedValue);
    this.isOpen = false;
    this.removeScrollListener();
  }

  ngOnDestroy() {
    this.removeScrollListener();
  }
}