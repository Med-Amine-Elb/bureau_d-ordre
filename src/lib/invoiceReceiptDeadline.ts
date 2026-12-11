import { differenceInDays, isValid, parseISO } from "date-fns";

export interface InvoiceReceiptComplianceRecord {
  new_document_type: number;
  new_invoice_date?: string | null;
  new_reception_date?: string | null;
}

const isValidDate = (value?: string | null): value is string => {
  if (!value?.trim()) return false;
  return isValid(parseISO(value));
};

export function isInvoiceReceiptDeadlineType(documentType: number): boolean {
  return documentType === 100 || documentType === 200;
}

export function isInvoiceReceiptOverdue(
  invoiceDate: string | null | undefined,
  receptionDate: string | null | undefined,
  limitDays: number,
): boolean {
  if (!isValidDate(invoiceDate) || !isValidDate(receptionDate)) return false;
  return differenceInDays(parseISO(receptionDate), parseISO(invoiceDate)) > limitDays;
}

export function calculateInvoiceReceiptCompliance(
  records: InvoiceReceiptComplianceRecord[],
  limitDays: number,
) {
  const inScope = records.filter((record) => isInvoiceReceiptDeadlineType(record.new_document_type));
  const evaluable = inScope.filter((record) =>
    isValidDate(record.new_invoice_date) && isValidDate(record.new_reception_date),
  );
  const overdueCount = evaluable.filter((record) =>
    isInvoiceReceiptOverdue(record.new_invoice_date, record.new_reception_date, limitDays),
  ).length;
  const compliantCount = evaluable.length - overdueCount;

  return {
    totalInScope: inScope.length,
    evaluatedCount: evaluable.length,
    compliantCount,
    overdueCount,
    missingDateCount: inScope.length - evaluable.length,
    rate: evaluable.length > 0 ? Math.round((compliantCount / evaluable.length) * 100) : 0,
  };
}
