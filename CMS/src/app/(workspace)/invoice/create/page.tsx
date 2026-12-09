'use client';
import {  createFileRoute  } from "@/src/lib/router-compat";
import { InvoiceCreatorView } from "@/components/invoices/invoice-creator-view";
import { BreadcrumbNav } from "@/components/ui/breadcrumb-nav";



function CreateInvoicePage() {
  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <BreadcrumbNav />
      <InvoiceCreatorView />
    </div>
  );
}

export default CreateInvoicePage;
