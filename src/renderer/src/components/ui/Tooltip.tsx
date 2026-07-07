import React from 'react'
import * as RadixTooltip from '@radix-ui/react-tooltip'
import { cn } from '../../lib/utils'

const TooltipProvider = RadixTooltip.Provider
const TooltipTrigger = RadixTooltip.Trigger

function Tooltip({ children, ...props }: RadixTooltip.TooltipProps): React.ReactElement {
  return <RadixTooltip.Root delayDuration={300} {...props}>{children}</RadixTooltip.Root>
}

const TooltipContent = React.forwardRef<React.ElementRef<typeof RadixTooltip.Content>, React.ComponentPropsWithoutRef<typeof RadixTooltip.Content>>(({ className, sideOffset = 4, ...props }, ref) => (
  <RadixTooltip.Portal>
    <RadixTooltip.Content ref={ref} sideOffset={sideOffset} className={cn('z-50 overflow-hidden rounded-md border border-border bg-popover px-3 py-1.5 text-xs text-popover-foreground shadow-md animate-fade-in', className)} {...props} />
  </RadixTooltip.Portal>
))
TooltipContent.displayName = RadixTooltip.Content.displayName

export { Tooltip, TooltipTrigger, TooltipContent, TooltipProvider }
