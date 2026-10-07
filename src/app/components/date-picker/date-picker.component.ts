/* eslint-disable @typescript-eslint/no-inferrable-types */
import { Component, Input, forwardRef, OnInit,ViewEncapsulation } from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR, FormsModule } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { CalendarModule } from 'primeng/calendar';
import { PrimeNGConfig } from 'primeng/api';

@Component({
    selector: 'date-picker',
    templateUrl: './date-picker.component.html',
    styleUrls: ['./date-picker.component.scss'],
    standalone: true,
    imports: [CommonModule, FormsModule, CalendarModule],
    encapsulation: ViewEncapsulation.None,
    providers: [
        {
            provide: NG_VALUE_ACCESSOR,
            useExisting: forwardRef(() => DatePickerComponent),
            multi: true
        }
    ]
})
export class DatePickerComponent implements ControlValueAccessor, OnInit {
    @Input() placeholder: string = 'Chọn ngày sinh (DD/MM/YYYY)';
    @Input() required: boolean = false;
    @Input() disabled: boolean = false;
    // NHẬN DÙNG CHUNG CLASS TỪ BÊN NGOÀI TRUYỀN VÀO
    @Input() inputClass: string = 'form-control'; 
    @Input() customClass: string = '';
    @Input() maxDate: Date | null = null;

    innerValue: any;

    constructor(private primengConfig: PrimeNGConfig) {}

    ngOnInit() {
        this.primengConfig.setTranslation({
            dayNames: ["Chủ Nhật", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy"],
            dayNamesShort: ["CN", "T2", "T3", "T4", "T5", "T6", "T7"],
            dayNamesMin: ["CN", "T2", "T3", "T4", "T5", "T6", "T7"],
            monthNames: ["Tháng Một", "Tháng Hai", "Tháng Ba", "Tháng Tư", "Tháng Năm", "Tháng Sáu", "Tháng Bảy", "Tháng Tám", "Tháng Chín", "Tháng Mười", "Tháng Mười Một", "Tháng Mười Hai"],
            monthNamesShort: ["Tháng 1", "Tháng 2", "Tháng 3", "Tháng 4", "Tháng 5", "Tháng 6", "Tháng 7", "Tháng 8", "Tháng 9", "Tháng 10", "Tháng 11", "Tháng 12"],
            today: 'Hôm nay',
            clear: 'Xóa'
        });
    }

    onChange: any = () => {};
    onTouched: any = () => {};

   writeValue(value: any): void {
        if (value) {
            // Nếu truyền từ ngoài vào là string "YYYY-MM-DD", chuyển về Date cho p-calendar hiểu
            if (typeof value === 'string') {
                const parts = value.split('-');
                if (parts.length === 3) {
                    this.innerValue = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
                    return;
                }
            }
            if (typeof value.toDate === 'function') {
                value = value.toDate();
            }
            this.innerValue = new Date(value);
            return;
        }
        this.innerValue = null;
    }

    registerOnChange(fn: any): void {
        this.onChange = fn;
    }

    registerOnTouched(fn: any): void {
        this.onTouched = fn;
    }

    setDisabledState?(isDisabled: boolean): void {
        this.disabled = isDisabled;
    }

    onModelChange(value: any) {
        this.innerValue = value;
        // Trả về chuỗi YYYY-MM-DD ra bên ngoài form
        this.onChange(this.formatDateOutput(value));
        this.onTouched();
    }

    onDateSelect(event: any) {
        this.innerValue = event;
        this.onChange(this.formatDateOutput(this.innerValue));
        this.onTouched();
    }
    onInputChange(event: Event) {
        const inputElement = event.target as HTMLInputElement;
        const inputValue = inputElement.value;
        
        if (!inputValue) {
            this.innerValue = null;
            this.onChange(null);
            return;
        }

        setTimeout(() => {
            this.onChange(this.formatDateOutput(this.innerValue));
            this.onTouched();
        });
    }
    onInputBlur() {
        // Cập nhật lại giá trị cuối cùng theo định dạng chuẩn và đánh dấu form đã touched
        this.onChange(this.formatDateOutput(this.innerValue));
        this.onTouched();
    }
    onClearClick() {
        this.innerValue = null;
        this.onChange(null);
        this.onTouched();
    }
    onKeyInput(event: any) {
        const inputElement = event.target as HTMLInputElement;
        let value = inputElement.value.replace(/\D/g, ''); 

        if (value.length > 8) {
            value = value.substring(0, 8); 
        }

        let formattedValue = '';
        if (value.length > 0) {
            formattedValue = value.substring(0, 2);
            if (value.length >= 3) {
                formattedValue += '/' + value.substring(2, 4);
            }
            if (value.length >= 5) {
                formattedValue += '/' + value.substring(4, 8);
            }
        }

        inputElement.value = formattedValue;

        if (value.length === 8) {
            const day = parseInt(value.substring(0, 2), 10);
            const month = parseInt(value.substring(2, 4), 10) - 1; 
            const year = parseInt(value.substring(4, 8), 10);

            const parsedDate = new Date(year, month, day);
            if (parsedDate.getFullYear() === year && parsedDate.getMonth() === month && parsedDate.getDate() === day) {
                this.innerValue = parsedDate;
                this.onChange(this.formatDateOutput(this.innerValue));
            }
        } else if (value.length === 0) {
            this.innerValue = null;
            this.onChange(null);
        }
    }
   private formatDateOutput(date: any): string | null {
        if (!date) return null;
        const d = new Date(date);
        if (isNaN(d.getTime())) return null;

        const year = d.getFullYear();
        const month = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        
        return `${year}-${month}-${day}`;
    }
}