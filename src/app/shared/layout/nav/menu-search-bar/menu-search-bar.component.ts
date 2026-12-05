import { Component, ElementRef, HostListener, Injector, ViewChild } from '@angular/core';
import { Router } from '@angular/router';
import { AppComponentBase } from '@shared/common/app-component-base';
import { AppMenuItem } from '../app-menu-item';
import { AppNavigationService } from '../app-navigation.service';

export interface SearchableMenuItem {
    name: string;
    normalizedName: string;
    parentName: string;
    normalizedParentName: string;
    icon: string;
    route: string;
    external?: boolean;
    parameters?: Record<string, any>;
}

@Component({
    selector: 'menu-search-bar',
    templateUrl: './menu-search-bar.component.html',
    styleUrls: ['./menu-search-bar.component.css'],
})
export class MenuSearchBarComponent extends AppComponentBase {
    @ViewChild('searchInput') searchInputRef?: ElementRef<HTMLInputElement>;

    allMenuItems: SearchableMenuItem[] = [];
    searchMenuResults: SearchableMenuItem[] = [];

    isMenuSearchActive = false;
    isDropdownOpen = false;
    query = '';
    activeIndex = -1;

    constructor(
        injector: Injector,
        private _appNavigationService: AppNavigationService,
        private router: Router,
        private hostEl: ElementRef<HTMLElement>
    ) {
        super(injector);
        this.initializeMenuSearch();
    }

    showMenuItem(menuItem: AppMenuItem): boolean {
        return this._appNavigationService.showMenuItem(menuItem);
    }

    @HostListener('document:click', ['$event'])
    onDocumentClick(event: MouseEvent): void {
        if (!this.hostEl.nativeElement.contains(event.target as Node)) {
            this.closeDropdown();
        }
    }

    @HostListener('document:keydown', ['$event'])
    onGlobalKeydown(event: KeyboardEvent): void {
        if (!this.isMenuSearchActive) {
            return;
        }
        const isCtrlK = (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k';
        if (isCtrlK) {
            event.preventDefault();
            this.focusSearch();
        }
    }

    focusSearch(): void {
        this.isDropdownOpen = true;
        this.filterItems(this.query);
        setTimeout(() => {
            this.searchInputRef?.nativeElement?.focus();
            this.searchInputRef?.nativeElement?.select();
        });
    }

    onInputFocus(): void {
        this.isDropdownOpen = true;
        this.filterItems(this.query);
    }

    onQueryChange(value: string): void {
        this.query = value || '';
        this.isDropdownOpen = true;
        this.filterItems(this.query);
    }

    onInputKeydown(event: KeyboardEvent): void {
        if (!this.isDropdownOpen) {
            if (event.key === 'ArrowDown') {
                this.isDropdownOpen = true;
                this.filterItems(this.query);
                event.preventDefault();
            }
            return;
        }

        const total = this.searchMenuResults.length;
        if (event.key === 'ArrowDown') {
            event.preventDefault();
            if (total > 0) {
                this.activeIndex = (this.activeIndex + 1) % total;
            }
        } else if (event.key === 'ArrowUp') {
            event.preventDefault();
            if (total > 0) {
                this.activeIndex = (this.activeIndex - 1 + total) % total;
            }
        } else if (event.key === 'Enter') {
            event.preventDefault();
            const target = this.activeIndex >= 0 && this.activeIndex < total
                ? this.searchMenuResults[this.activeIndex]
                : this.searchMenuResults[0];
            if (target) {
                this.selectMenuItem(target);
            }
        } else if (event.key === 'Escape') {
            event.preventDefault();
            this.closeDropdown();
            this.searchInputRef?.nativeElement?.blur();
        }
    }

    clearQuery(event?: MouseEvent): void {
        event?.stopPropagation();
        this.query = '';
        this.filterItems('');
        this.searchInputRef?.nativeElement?.focus();
    }

    closeDropdown(): void {
        this.isDropdownOpen = false;
        this.activeIndex = -1;
    }

    selectMenuItem(item: SearchableMenuItem): void {
        if (!item || !item.route) {
            return;
        }
        this.closeDropdown();
        if (item.external) {
            window.open(item.route, '_blank');
            this.query = '';
            return;
        }
        this.router.navigate([item.route], { queryParams: item.parameters }).then(() => {
            this.query = '';
        });
    }

    private filterItems(rawQuery: string): void {
        const trimmed = (rawQuery || '').trim();
        if (!trimmed) {
            this.searchMenuResults = this.allMenuItems.slice(0, 8);
            this.activeIndex = this.searchMenuResults.length > 0 ? 0 : -1;
            return;
        }

        const normalizedQuery = this.normalizeText(trimmed);
        this.searchMenuResults = this.allMenuItems
            .filter(
                (item) =>
                    item.normalizedName.includes(normalizedQuery) ||
                    item.normalizedParentName.includes(normalizedQuery) ||
                    item.route.toLowerCase().includes(normalizedQuery)
            )
            .slice(0, 10);

        this.activeIndex = this.searchMenuResults.length > 0 ? 0 : -1;
    }

    private normalizeText(value: string): string {
        return (value || '')
            .toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .replace(/đ/g, 'd')
            .trim();
    }

    private collectMenuItems(items: AppMenuItem[], parentName = ''): SearchableMenuItem[] {
        const collected: SearchableMenuItem[] = [];
        for (const item of items || []) {
            if (!this.showMenuItem(item)) {
                continue;
            }
            const localizedName = this.l(item.name);
            if (item.route) {
                collected.push({
                    name: localizedName,
                    normalizedName: this.normalizeText(localizedName),
                    parentName,
                    normalizedParentName: this.normalizeText(parentName),
                    icon: item.icon || 'fa-solid fa-circle-dot',
                    route: item.route,
                    external: item.external,
                    parameters: item.parameters as Record<string, any>,
                });
            }
            if (item.items && item.items.length > 0) {
                collected.push(...this.collectMenuItems(item.items, localizedName));
            }
        }
        return collected;
    }

    private initializeMenuSearch(): void {
        const rootMenu = this._appNavigationService.getMenu();
        this.allMenuItems = this.collectMenuItems(rootMenu?.items || []);
        this.searchMenuResults = this.allMenuItems.slice(0, 8);
        this.isMenuSearchActive = this.allMenuItems.length > 0;
    }
}
