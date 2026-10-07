import { Component, EventEmitter, Output, ViewChild } from '@angular/core';
import { ModalDirective } from 'ngx-bootstrap/modal';

@Component({
    selector: 'batch-employee-modal',
    templateUrl: './batch-employee-modal.component.html',
    styleUrls: ['./batch-employee-modal.component.scss']
})
export class BatchEmployeeModalComponent {
    @ViewChild('batchModal', { static: true }) modal: ModalDirective;
    @Output() onSelectMultiple = new EventEmitter<any[]>();

    filterText = '';
    employeeList: any[] = [];
    allEmployees: any[] = [];

    show(employees: any[]): void {
        this.allEmployees = employees.map(e => ({ ...e, selected: false }));
        this.employeeList = [...this.allEmployees];
        this.filterText = '';
        this.modal.show();
    }

    close(): void {
        this.modal.hide();
    }

    // Xử lý phím Enter chung trong modal
    onModalKeydown(event: KeyboardEvent): void {
        // Nếu người dùng đang gõ trong ô input tìm kiếm và ấn Enter, ta có thể bỏ qua hoặc để tìm kiếm
        const target = event.target as HTMLElement;
        if (target && target.tagName === 'INPUT' && target.classList.contains('search-input-premium')) {
            return; // Không trigger xác nhận khi đang gõ tìm kiếm
        }

        event.preventDefault();
        this.confirmSelection();
    }

    searchEmployees(): void {
        const keyword = this.filterText.toLowerCase().trim();
        if (!keyword) {
            this.employeeList = [...this.allEmployees];
            return;
        }
        this.employeeList = this.allEmployees.filter(e => 
            (e.emP_NAME && e.emP_NAME.toLowerCase().includes(keyword)) ||
            (e.emP_PHONE && e.emP_PHONE.includes(keyword)) ||
            (e.emP_ID && e.emP_ID.toLowerCase().includes(keyword))
        );
    }

    isAllSelected(): boolean {
        return this.employeeList.length > 0 && this.employeeList.every(e => e.selected);
    }

    toggleSelectAll(event: any): void {
        const checked = event.target.checked;
        this.employeeList.forEach(e => e.selected = checked);
    }

    getSelectedCount(): number {
        return this.allEmployees.filter(e => e.selected).length;
    }

    confirmSelection(): void {
        const selectedItems = this.allEmployees.filter(e => e.selected);
        if (selectedItems.length === 0) {
            abp.message.warn('Vui lòng chọn ít nhất một nhân sự!', 'Cảnh báo');
            return;
        }
        this.onSelectMultiple.emit(selectedItems);
        this.close();
    }
}