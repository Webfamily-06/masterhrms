'use client';

import { BreadcrumbNav } from '@/components/ui/breadcrumb-nav';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Layers,
  Plus,
} from 'lucide-react';

import { PageHeader } from "@/components/ui/page-header";
const LEVELS = [
  { level: 1, title: 'Direct Line Manager', appliesTo: 'Leave, Overtime & Expense (< ₹5,000)', sla: '24 Hours' },
  { level: 2, title: 'Department Head (HOD)', appliesTo: 'High Value Expense (₹5,000 - ₹50,000)', sla: '48 Hours' },
  { level: 3, title: 'Finance & HR Director', appliesTo: 'Statutory Filings, Capital Spend & Payroll', sla: '72 Hours' },
  { level: 4, title: 'Executive Board / Managing Director', appliesTo: 'Budget Modifications & Org Restructuring', sla: '5 Days' },
];

export default function WorkflowApprovalLevelsPage() {
  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <BreadcrumbNav className="mb-2" />

      <PageHeader title="Workflow Approval Hierarchy Levels" description="Multi-tiered signing authorities, escalation rules, and delegation tiers." />

      <Card className="border-border">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/40">
                <TableHead className="w-24 text-center">Tier</TableHead>
                <TableHead>Approval Role</TableHead>
                <TableHead>Scope of Authority</TableHead>
                <TableHead className="text-center">SLA Deadline</TableHead>
                <TableHead className="text-center">Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {LEVELS.map((lvl) => (
                <TableRow key={lvl.level}>
                  <TableCell className="text-center font-bold text-primary">Level {lvl.level}</TableCell>
                  <TableCell className="font-medium">{lvl.title}</TableCell>
                  <TableCell className="text-sm text-muted-foreground">{lvl.appliesTo}</TableCell>
                  <TableCell className="text-center font-mono text-xs">{lvl.sla}</TableCell>
                  <TableCell className="text-center">
                    <Badge variant="default">ENFORCED</Badge>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </Card>
    </div>
  );
}
