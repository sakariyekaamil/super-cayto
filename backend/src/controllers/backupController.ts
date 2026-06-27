import { Response } from 'express';
import prisma from '../prisma/client';
import { AuthRequest } from '../middleware/auth';
import { AppError, asyncHandler } from '../utils/helpers';

const BACKUP_VERSION = '1.0';

const serializeValue = (value: unknown): unknown => {
  if (value instanceof Date) return value.toISOString();
  if (value && typeof value === 'object' && 'toFixed' in value) return String(value);
  return value;
};

const serializeRow = <T extends Record<string, unknown>>(row: T): Record<string, unknown> => {
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(row)) {
    result[key] = serializeValue(value);
  }
  return result;
};

interface BackupPayload {
  version: string;
  exportedAt: string;
  app: string;
  data: {
    users: Record<string, unknown>[];
    categories: Record<string, unknown>[];
    suppliers: Record<string, unknown>[];
    products: Record<string, unknown>[];
    customers: Record<string, unknown>[];
    purchases: Record<string, unknown>[];
    purchaseDetails: Record<string, unknown>[];
    sales: Record<string, unknown>[];
    saleItems: Record<string, unknown>[];
    payments: Record<string, unknown>[];
    employees: Record<string, unknown>[];
    salaryPayments: Record<string, unknown>[];
  };
}

const parseDate = (value: unknown): Date => new Date(String(value));

const resetSequences = async () => {
  const sequences = [
    ['users', 'user_id'],
    ['categories', 'category_id'],
    ['suppliers', 'supplier_id'],
    ['products', 'product_id'],
    ['customers', 'customer_id'],
    ['purchases', 'purchase_id'],
    ['purchase_details', 'purchase_detail_id'],
    ['sales', 'sale_id'],
    ['sale_items', 'sale_item_id'],
    ['payments', 'payment_id'],
    ['employees', 'employee_id'],
    ['salary_payments', 'salary_payment_id'],
  ] as const;

  for (const [table, column] of sequences) {
    await prisma.$executeRawUnsafe(
      `SELECT setval(pg_get_serial_sequence('${table}', '${column}'), COALESCE((SELECT MAX(${column}) FROM ${table}), 1))`
    );
  }
};

export const getBackupSummary = asyncHandler(async (_req: AuthRequest, res: Response) => {
  const [
    users,
    categories,
    suppliers,
    products,
    customers,
    purchases,
    sales,
    payments,
    employees,
    salaryPayments,
  ] = await Promise.all([
    prisma.user.count(),
    prisma.category.count(),
    prisma.supplier.count(),
    prisma.product.count(),
    prisma.customer.count(),
    prisma.purchase.count(),
    prisma.sale.count(),
    prisma.payment.count(),
    prisma.employee.count(),
    prisma.salaryPayment.count(),
  ]);

  res.json({
    success: true,
    data: {
      users,
      categories,
      suppliers,
      products,
      customers,
      purchases,
      sales,
      payments,
      employees,
      salaryPayments,
      totalRecords: users + categories + suppliers + products + customers + purchases + sales + payments + employees + salaryPayments,
    },
  });
});

export const exportBackup = asyncHandler(async (_req: AuthRequest, res: Response) => {
  const [
    users,
    categories,
    suppliers,
    products,
    customers,
    purchases,
    purchaseDetails,
    sales,
    saleItems,
    payments,
    employees,
    salaryPayments,
  ] = await Promise.all([
    prisma.user.findMany(),
    prisma.category.findMany(),
    prisma.supplier.findMany(),
    prisma.product.findMany(),
    prisma.customer.findMany(),
    prisma.purchase.findMany(),
    prisma.purchaseDetail.findMany(),
    prisma.sale.findMany(),
    prisma.saleItem.findMany(),
    prisma.payment.findMany(),
    prisma.employee.findMany(),
    prisma.salaryPayment.findMany(),
  ]);

  const backup: BackupPayload = {
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    app: 'Alraxma Supermarket',
    data: {
      users: users.map((row) => serializeRow({ ...row, refreshToken: null })),
      categories: categories.map(serializeRow),
      suppliers: suppliers.map(serializeRow),
      products: products.map(serializeRow),
      customers: customers.map(serializeRow),
      purchases: purchases.map(serializeRow),
      purchaseDetails: purchaseDetails.map(serializeRow),
      sales: sales.map(serializeRow),
      saleItems: saleItems.map(serializeRow),
      payments: payments.map(serializeRow),
      employees: employees.map(serializeRow),
      salaryPayments: salaryPayments.map(serializeRow),
    },
  };

  const filename = `alraxma-backup-${new Date().toISOString().slice(0, 10)}.json`;
  const json = JSON.stringify(backup, null, 2);

  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.send(json);
});

export const restoreBackup = asyncHandler(async (req: AuthRequest, res: Response) => {
  const payload = req.body as BackupPayload;

  if (!payload?.version || !payload?.data) {
    throw new AppError('Invalid backup file format', 400);
  }

  const { data } = payload;

  await prisma.$transaction(async (tx) => {
    await tx.salaryPayment.deleteMany();
    await tx.payment.deleteMany();
    await tx.saleItem.deleteMany();
    await tx.sale.deleteMany();
    await tx.purchaseDetail.deleteMany();
    await tx.purchase.deleteMany();
    await tx.product.deleteMany();
    await tx.employee.deleteMany();
    await tx.customer.deleteMany();
    await tx.category.deleteMany();
    await tx.supplier.deleteMany();
    await tx.user.deleteMany();

    for (const row of data.users) {
      await tx.user.create({
        data: {
          userId: Number(row.userId),
          fullName: String(row.fullName),
          username: String(row.username),
          password: String(row.password),
          role: row.role as 'ADMIN' | 'MANAGER' | 'CASHIER',
          createdAt: parseDate(row.createdAt),
          refreshToken: null,
        },
      });
    }

    for (const row of data.categories) {
      await tx.category.create({
        data: {
          categoryId: Number(row.categoryId),
          categoryName: String(row.categoryName),
          description: row.description ? String(row.description) : null,
        },
      });
    }

    for (const row of data.suppliers) {
      await tx.supplier.create({
        data: {
          supplierId: Number(row.supplierId),
          supplierName: String(row.supplierName),
          phone: row.phone ? String(row.phone) : null,
          address: row.address ? String(row.address) : null,
        },
      });
    }

    for (const row of data.products) {
      await tx.product.create({
        data: {
          productId: Number(row.productId),
          productName: String(row.productName),
          categoryId: Number(row.categoryId),
          supplierId: Number(row.supplierId),
          barcode: row.barcode ? String(row.barcode) : null,
          buyingPrice: String(row.buyingPrice),
          sellingPrice: String(row.sellingPrice),
          quantity: Number(row.quantity),
        },
      });
    }

    for (const row of data.customers) {
      await tx.customer.create({
        data: {
          customerId: Number(row.customerId),
          fullName: String(row.fullName),
          phone: row.phone ? String(row.phone) : null,
          address: row.address ? String(row.address) : null,
        },
      });
    }

    for (const row of data.purchases) {
      await tx.purchase.create({
        data: {
          purchaseId: Number(row.purchaseId),
          supplierId: Number(row.supplierId),
          userId: Number(row.userId),
          purchaseDate: parseDate(row.purchaseDate),
          totalAmount: String(row.totalAmount),
        },
      });
    }

    for (const row of data.purchaseDetails) {
      await tx.purchaseDetail.create({
        data: {
          purchaseDetailId: Number(row.purchaseDetailId),
          purchaseId: Number(row.purchaseId),
          productId: Number(row.productId),
          quantity: Number(row.quantity),
          unitPrice: String(row.unitPrice),
        },
      });
    }

    for (const row of data.sales) {
      await tx.sale.create({
        data: {
          saleId: Number(row.saleId),
          customerId: row.customerId != null ? Number(row.customerId) : null,
          userId: Number(row.userId),
          saleDate: parseDate(row.saleDate),
          totalAmount: String(row.totalAmount),
        },
      });
    }

    for (const row of data.saleItems) {
      await tx.saleItem.create({
        data: {
          saleItemId: Number(row.saleItemId),
          saleId: Number(row.saleId),
          productId: Number(row.productId),
          quantity: Number(row.quantity),
          unitPrice: String(row.unitPrice),
          subTotal: String(row.subTotal),
        },
      });
    }

    for (const row of data.payments) {
      await tx.payment.create({
        data: {
          paymentId: Number(row.paymentId),
          saleId: Number(row.saleId),
          paymentMethod: row.paymentMethod as 'CASH' | 'ZAAD' | 'EDAHAB' | 'CARD',
          paidAmount: String(row.paidAmount),
          discount: String(row.discount ?? 0),
          totalAmount: String(row.totalAmount),
          changeAmount: String(row.changeAmount ?? 0),
          paymentDate: parseDate(row.paymentDate),
        },
      });
    }

    for (const row of data.employees) {
      await tx.employee.create({
        data: {
          employeeId: Number(row.employeeId),
          fullName: String(row.fullName),
          phone: row.phone ? String(row.phone) : null,
          position: String(row.position),
          salary: String(row.salary),
          hireDate: parseDate(row.hireDate),
          status: row.status as 'ACTIVE' | 'INACTIVE',
        },
      });
    }

    for (const row of data.salaryPayments) {
      await tx.salaryPayment.create({
        data: {
          salaryPaymentId: Number(row.salaryPaymentId),
          employeeId: Number(row.employeeId),
          amount: String(row.amount),
          paymentMonth: Number(row.paymentMonth),
          paymentYear: Number(row.paymentYear),
          paymentDate: parseDate(row.paymentDate),
        },
      });
    }
  });

  await resetSequences();

  res.json({ success: true, message: 'Backup restored successfully. Please log in again if needed.' });
});
