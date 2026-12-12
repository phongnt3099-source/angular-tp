import { PermissionCheckerService } from 'abp-ng2-module';
import { AppSessionService } from '@shared/common/session/app-session.service';

import { Injectable } from '@angular/core';
import { AppMenu } from './app-menu';
import { AppMenuItem } from './app-menu-item';

@Injectable()
export class AppNavigationService {
    constructor(
        private _permissionCheckerService: PermissionCheckerService,
        private _appSessionService: AppSessionService
    ) { }

    getMenu(): AppMenu {
        return new AppMenu('MainMenu', 'MainMenu', [
            Object.assign(
                new AppMenuItem(
                    'Dashboard',
                    'Pages.Administration.Host.Dashboard',
                    'fa-solid fa-chart-pie',
                    '/app/admin/hostDashboard'
                ),
                { sectionLabel: 'Tổng quan' }
            ),
            Object.assign(
                new AppMenuItem('Dashboard', 'Pages.Tenant.Dashboard', 'fa-solid fa-chart-pie', '/app/main/dashboard'),
                { sectionLabel: 'Tổng quan' }
            ),
            Object.assign(
                new AppMenuItem('Tenants', 'Pages.Tenants', 'fa-solid fa-building', '/app/admin/tenants'),
                { sectionLabel: 'Quản trị hệ thống' }
            ),
            new AppMenuItem('Editions', 'Pages.Editions', 'fa-solid fa-cubes', '/app/admin/editions'),
            new AppMenuItem(
                'Administration',
                '',
                'fa-solid fa-sliders',
                '',
                [],
                [
                    new AppMenuItem(
                        'OrganizationUnits',
                        'Pages.Administration.OrganizationUnits',
                        'fa-solid fa-sitemap',
                        '/app/admin/organization-units'
                    ),
                    new AppMenuItem('Roles', 'Pages.Administration.Roles', 'fa-solid fa-user-shield', '/app/admin/roles'),
                    new AppMenuItem('Users', 'Pages.Administration.Users', 'fa-solid fa-user-gear', '/app/admin/users'),
                    new AppMenuItem(
                        'Languages',
                        'Pages.Administration.Languages',
                        'fa-solid fa-language',
                        '/app/admin/languages',
                        ['/app/admin/languages/{name}/texts']
                    ),
                    new AppMenuItem(
                        'AuditLogs',
                        'Pages.Administration.AuditLogs',
                        'fa-solid fa-clock-rotate-left',
                        '/app/admin/auditLogs'
                    ),
                    new AppMenuItem(
                        'Maintenance',
                        'Pages.Administration.Host.Maintenance',
                        'fa-solid fa-screwdriver-wrench',
                        '/app/admin/maintenance'
                    ),
                    new AppMenuItem(
                        'Subscription',
                        'Pages.Administration.Tenant.SubscriptionManagement',
                        'fa-solid fa-crown',
                        '/app/admin/subscription-management'
                    ),
                    new AppMenuItem(
                        'VisualSettings',
                        'Pages.Administration.UiCustomization',
                        'fa-solid fa-palette',
                        '/app/admin/ui-customization'
                    ),
                    new AppMenuItem(
                        'WebhookSubscriptions',
                        'Pages.Administration.WebhookSubscription',
                        'fa-solid fa-plug',
                        '/app/admin/webhook-subscriptions'
                    ),
                    new AppMenuItem(
                        'DynamicProperties',
                        'Pages.Administration.DynamicProperties',
                        'fa-solid fa-tags',
                        '/app/admin/dynamic-property'
                    ),
                    new AppMenuItem(
                        'Notifications',
                        '',
                        'fa-solid fa-bell',
                        '',
                        [],
                        [
                            new AppMenuItem(
                                'Inbox',
                                '',
                                'fa-solid fa-inbox',
                                '/app/notifications'
                            ),
                            new AppMenuItem(
                                'MassNotifications',
                                'Pages.Administration.MassNotification',
                                'fa-solid fa-paper-plane',
                                '/app/admin/mass-notifications'
                            )
                        ]
                    ),
                    new AppMenuItem(
                        'Settings',
                        'Pages.Administration.Host.Settings',
                        'fa-solid fa-gear',
                        '/app/admin/hostSettings'
                    ),
                    new AppMenuItem(
                        'Settings',
                        'Pages.Administration.Tenant.Settings',
                        'fa-solid fa-gear',
                        '/app/admin/tenantSettings'
                    )
                ]
            ),
            Object.assign(
                new AppMenuItem(
                    'Lịch hẹn',
                    'Pages.Medical.Appointment',
                    'fa-solid fa-calendar-check',
                    '/app/admin/appointment-list'
                ),
                { sectionLabel: 'Lâm sàng & Khám' }
            ),
            new AppMenuItem(
                'Khách Hàng',
                'Pages.Common.Customer',
                'fa-solid fa-hospital-user',
                '/app/admin/customer-list'
            ),
            new AppMenuItem(
                'Y khoa',
                '',
                'fa-solid fa-stethoscope',
                '',
                [], // <-- tham số thứ 5: routeTemplates (menu cha để rỗng)
                [   // <-- tham số thứ 6: items (danh sách menu con)
                    // 1. Danh sách Phiếu khám & Điều trị
                    new AppMenuItem(
                        'Khám & điều trị',
                        'Pages.Medical.Examination',
                        'fa-solid fa-notes-medical',
                        '/app/admin/medical/examination',
                        [ // <-- tham số thứ 5: routeTemplates
                            '/app/admin/medical/examination/examination-create',
                            '/app/admin/medical/examination/examination-create/{id}',
                            '/app/admin/medical/examination/examination-edit/{id}',
                        ]
                    ),

                    // 2. Hồ sơ bệnh án điện tử (EMR)
                    new AppMenuItem(
                        'Bệnh án lưu tạm',
                        '',
                        'fa-solid fa-file-medical',
                        '/app/admin/medical/electronic-medical-record',
                        [ // <-- tham số thứ 5: routeTemplates
                            '/app/admin/medical/electronic-medical-record/{id}',
                        ]
                    ),
                ]
            ),
            Object.assign(
                new AppMenuItem(
                    'Thu & Chi',
                    'Pages.Finance.Transaction',
                    'fa-solid fa-wallet',
                    '/app/admin/transaction'
                ),
                { sectionLabel: 'Vận hành & Danh mục' }
            ),
            new AppMenuItem(
                'Nhân sự',
                'Pages.Common.Employee',
                'fa-solid fa-user-doctor',
                '/app/admin/employee'
            ),
            new AppMenuItem(
                'Cấu hình chấm công',
                'Pages.Common.Holiday',
                'fa-solid fa-business-time',
                '/app/admin/attendance/attendance-config'
            ),
            new AppMenuItem(
                'Danh mục',
                '',
                'fa-solid fa-layer-group',
                '',
                [],
                [
                    new AppMenuItem(
                        'Nhóm thủ thuật',
                        'Pages.Common.ServiceType',
                        'fa-solid fa-folder-tree',
                        '/app/admin/catalog/procedure-group'
                    ),
                    new AppMenuItem(
                        'Thủ thuật',
                        'Pages.Common.Service',
                        'fa-solid fa-tooth',
                        '/app/admin/catalog/procedure'
                    ),
                    new AppMenuItem(
                        'Nguy cơ & Tai biến',
                        'Pages.Common.ProcedureRisk',
                        'fa-solid fa-triangle-exclamation',
                        '/app/admin/catalog/procedure-risk'
                    ),
                ]
            ),
        ]);
    }

    checkChildMenuItemPermission(menuItem): boolean {
        for (let i = 0; i < menuItem.items.length; i++) {
            let subMenuItem = menuItem.items[i];

            if (subMenuItem.permissionName === '' || subMenuItem.permissionName === null) {
                if (subMenuItem.route) {
                    return true;
                }
            } else if (this._permissionCheckerService.isGranted(subMenuItem.permissionName)) {
                if (!subMenuItem.hasFeatureDependency()) {
                    return true;
                }

                if (subMenuItem.featureDependencySatisfied()) {
                    return true;
                }
            }

            if (subMenuItem.items && subMenuItem.items.length) {
                let isAnyChildItemActive = this.checkChildMenuItemPermission(subMenuItem);
                if (isAnyChildItemActive) {
                    return true;
                }
            }
        }

        return false;
    }

    showMenuItem(menuItem: AppMenuItem): boolean {
        if (
            menuItem.permissionName === 'Pages.Administration.Tenant.SubscriptionManagement' &&
            this._appSessionService.tenant &&
            !this._appSessionService.tenant.edition
        ) {
            return false;
        }

        let hideMenuItem = false;

        if (menuItem.requiresAuthentication && !this._appSessionService.user) {
            hideMenuItem = true;
        }

        if (menuItem.permissionName && !this._permissionCheckerService.isGranted(menuItem.permissionName)) {
            hideMenuItem = true;
        }

        if (this._appSessionService.tenant || !abp.multiTenancy.ignoreFeatureCheckForHostUsers) {
            if (menuItem.hasFeatureDependency() && !menuItem.featureDependencySatisfied()) {
                hideMenuItem = true;
            }
        }

        if (!hideMenuItem && menuItem.items && menuItem.items.length) {
            return this.checkChildMenuItemPermission(menuItem);
        }

        return !hideMenuItem;
    }

    /**
     * Returns all menu items recursively
     */
    getAllMenuItems(): AppMenuItem[] {
        let menu = this.getMenu();
        let allMenuItems: AppMenuItem[] = [];
        menu.items.forEach((menuItem) => {
            allMenuItems = allMenuItems.concat(this.getAllMenuItemsRecursive(menuItem));
        });

        return allMenuItems;
    }

    private getAllMenuItemsRecursive(menuItem: AppMenuItem): AppMenuItem[] {
        if (!menuItem.items) {
            return [menuItem];
        }

        let menuItems = [menuItem];
        menuItem.items.forEach((subMenu) => {
            menuItems = menuItems.concat(this.getAllMenuItemsRecursive(subMenu));
        });

        return menuItems;
    }
}
