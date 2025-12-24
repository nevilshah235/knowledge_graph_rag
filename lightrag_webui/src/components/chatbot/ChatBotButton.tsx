import { useState } from 'react'
import Button from '@/components/ui/Button'
import { cn } from '@/lib/utils'
import { webuiPrefix } from '@/lib/constants'
import ChatBotDialog from './ChatBotDialog'

export default function ChatBotButton() {
  const [isOpen, setIsOpen] = useState(false)

  return (
    <>
      <Button
        onClick={() => setIsOpen(true)}
        className={cn(
          'fixed bottom-6 right-6 z-50',
          'h-16 w-16 rounded-full',
          'bg-white dark:bg-gray-800 hover:bg-gray-100 dark:hover:bg-gray-700',
          'shadow-lg border-2 border-emerald-500',
          'transition-all duration-200',
          'hover:scale-110 active:scale-95',
          'flex items-center justify-center',
          'overflow-hidden p-0'
        )}
        size="icon"
        aria-label="Open chatbot"
      >
        <img
          src={`${webuiPrefix}chatbot-logo.png`}
          alt="Toastmasters Chatbot"
          className="h-full w-full object-contain rounded-full p-1"
          onError={(e) => {
            // Fallback to emerald background with message icon if image not found
            const target = e.target as HTMLImageElement
            target.style.display = 'none'
            const parent = target.parentElement
            if (parent) {
              parent.className = cn(
                'fixed bottom-6 right-6 z-50',
                'h-16 w-16 rounded-full',
                'bg-emerald-500 hover:bg-emerald-600',
                'text-white shadow-lg',
                'transition-all duration-200',
                'hover:scale-110 active:scale-95',
                'flex items-center justify-center',
                'text-2xl'
              )
              parent.textContent = '💬'
            }
          }}
        />
      </Button>
      <ChatBotDialog open={isOpen} onOpenChange={setIsOpen} />
    </>
  )
}

