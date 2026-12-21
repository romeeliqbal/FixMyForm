import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const badgeVariants = cva(
  'inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium',
  {
    variants: {
      variant: {
        default: 'bg-[#EFF6FF] text-[#1D4ED8] border border-[#BFDBFE]',
        secondary: 'bg-[#F1F5F9] text-[#475569] border border-[#E2E8F0]',
        success: 'bg-[#F0FDF4] text-[#16A34A] border border-[#BBF7D0]',
        warning: 'bg-[#FFFBEB] text-[#D97706] border border-[#FDE68A]',
        destructive: 'bg-[#FEF2F2] text-[#DC2626] border border-[#FECACA]',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
