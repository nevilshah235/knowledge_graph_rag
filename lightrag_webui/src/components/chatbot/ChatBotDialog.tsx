import { useState, useCallback, useRef, useEffect } from 'react'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/Dialog'
import Textarea from '@/components/ui/Textarea'
import Input from '@/components/ui/Input'
import Button from '@/components/ui/Button'
import { queryText, queryTextStream } from '@/api/lightrag'
import { errorMessage } from '@/lib/utils'
import { useSettingsStore } from '@/stores/settings'
import { ChatMessage, MessageWithError } from '@/components/retrieval/ChatMessage'
import { EraserIcon, SendIcon, CopyIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { copyToClipboard } from '@/utils/clipboard'
import type { QueryMode } from '@/api/lightrag'
import { throttle } from '@/lib/utils'
import { useDebounce } from '@/hooks/useDebounce'
import { webuiPrefix } from '@/lib/constants'

// Helper function to generate unique IDs
const generateUniqueId = () => {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `id-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
};

// LaTeX completeness detection
const detectLatexCompleteness = (content: string): boolean => {
  const blockLatexMatches = content.match(/\$\$/g) || []
  const hasUnclosedBlock = blockLatexMatches.length % 2 !== 0
  const contentWithoutBlocks = content.replace(/\$\$[\s\S]*?\$\$/g, '')
  const inlineLatexMatches = contentWithoutBlocks.match(/(?<!\$)\$(?!\$)/g) || []
  const hasUnclosedInline = inlineLatexMatches.length % 2 !== 0
  return !hasUnclosedBlock && !hasUnclosedInline
}

// COT parsing function
const parseCOTContent = (content: string) => {
  const thinkStartTag = '<think>'
  const thinkEndTag = '</think>'
  const startMatches: number[] = []
  const endMatches: number[] = []

  let startIndex = 0
  while ((startIndex = content.indexOf(thinkStartTag, startIndex)) !== -1) {
    startMatches.push(startIndex)
    startIndex += thinkStartTag.length
  }

  let endIndex = 0
  while ((endIndex = content.indexOf(thinkEndTag, endIndex)) !== -1) {
    endMatches.push(endIndex)
    endIndex += thinkEndTag.length
  }

  const hasThinkStart = startMatches.length > 0
  const hasThinkEnd = endMatches.length > 0
  const isThinking = hasThinkStart && (startMatches.length > endMatches.length)

  let thinkingContent = ''
  let displayContent = content

  if (hasThinkStart) {
    if (hasThinkEnd && startMatches.length === endMatches.length) {
      const lastStartIndex = startMatches[startMatches.length - 1]
      const lastEndIndex = endMatches[endMatches.length - 1]

      if (lastEndIndex > lastStartIndex) {
        thinkingContent = content.substring(
          lastStartIndex + thinkStartTag.length,
          lastEndIndex
        ).trim()
        displayContent = content.substring(lastEndIndex + thinkEndTag.length).trim()
      }
    } else if (isThinking) {
      const lastStartIndex = startMatches[startMatches.length - 1]
      thinkingContent = content.substring(lastStartIndex + thinkStartTag.length)
      displayContent = ''
    }
  }

  return {
    isThinking,
    thinkingContent,
    displayContent,
    hasValidThinkBlock: hasThinkStart && hasThinkEnd && startMatches.length === endMatches.length
  }
}

interface ChatBotDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

const CHATBOT_HISTORY_KEY = 'lightrag_chatbot_history'

export default function ChatBotDialog({ open, onOpenChange }: ChatBotDialogProps) {
  const { t } = useTranslation()
  const [messages, setMessages] = useState<MessageWithError[]>(() => {
    // Load chat history from localStorage on mount
    try {
      const stored = localStorage.getItem(CHATBOT_HISTORY_KEY)
      if (stored) {
        const history = JSON.parse(stored) as MessageWithError[]
        return history.map((msg, index) => ({
          ...msg,
          id: msg.id || `hist-${Date.now()}-${index}`,
          mermaidRendered: msg.mermaidRendered ?? true,
          latexRendered: msg.latexRendered ?? true
        }))
      }
    } catch (error) {
      console.error('Error loading chatbot history:', error)
    }
    return []
  })
  const [inputValue, setInputValue] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [inputError, setInputError] = useState('')
  const inputRef = useRef<HTMLInputElement | HTMLTextAreaElement>(null)
  const hasMultipleLines = inputValue.includes('\n')
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const messagesContainerRef = useRef<HTMLDivElement>(null)
  const shouldFollowScrollRef = useRef(true)
  const thinkingStartTime = useRef<number | null>(null)
  const thinkingProcessed = useRef(false)
  const isReceivingResponseRef = useRef(false)

  // Persist chat history to localStorage whenever messages change
  useEffect(() => {
    if (messages.length > 0) {
      try {
        localStorage.setItem(CHATBOT_HISTORY_KEY, JSON.stringify(messages))
      } catch (error) {
        console.error('Error saving chatbot history:', error)
      }
    }
  }, [messages])

  const scrollToBottom = useCallback(() => {
    requestAnimationFrame(() => {
      if (messagesEndRef.current) {
        messagesEndRef.current.scrollIntoView({ behavior: 'auto' })
      }
    })
  }, [])

  const handleChange = useCallback((e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    setInputValue(e.target.value)
    if (inputError) setInputError('')
  }, [inputError])

  const handleSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault()
      if (!inputValue.trim() || isLoading) return

      const allowedModes: QueryMode[] = ['naive', 'local', 'global', 'hybrid', 'mix', 'bypass']
      const prefixMatch = inputValue.match(/^\/(\w+)\s+([\s\S]+)/)
      let modeOverride: QueryMode | undefined = undefined
      let actualQuery = inputValue

      if (/^\/\S+/.test(inputValue) && !prefixMatch) {
        setInputError(t('retrievePanel.retrieval.queryModePrefixInvalid'))
        return
      }

      if (prefixMatch) {
        const mode = prefixMatch[1] as QueryMode
        const query = prefixMatch[2]
        if (!allowedModes.includes(mode)) {
          setInputError(
            t('retrievePanel.retrieval.queryModeError', {
              modes: 'naive, local, global, hybrid, mix, bypass',
            })
          )
          return
        }
        modeOverride = mode
        actualQuery = query
      }

      setInputError('')
      thinkingStartTime.current = null
      thinkingProcessed.current = false

      const userMessage: MessageWithError = {
        id: generateUniqueId(),
        content: inputValue,
        role: 'user'
      }

      const assistantMessage: MessageWithError = {
        id: generateUniqueId(),
        content: '',
        role: 'assistant',
        mermaidRendered: false,
        latexRendered: false,
        thinkingTime: null,
        thinkingContent: undefined,
        displayContent: undefined,
        isThinking: false,
        references: undefined
      }

      const prevMessages = [...messages]
      setMessages([...prevMessages, userMessage, assistantMessage])
      shouldFollowScrollRef.current = true
      isReceivingResponseRef.current = true

      setTimeout(() => {
        scrollToBottom()
      }, 0)

      setInputValue('')
      setIsLoading(true)

      const updateAssistantMessage = (chunk: string, isError?: boolean) => {
        // Debug logging (always enabled for troubleshooting)
        if (chunk) {
          console.log('[ChatBotDialog] Chunk received:', chunk.substring(0, 50) + (chunk.length > 50 ? '...' : ''))
        }
        
        assistantMessage.content += chunk

        if (assistantMessage.content.includes('<think>') && !thinkingStartTime.current) {
          thinkingStartTime.current = Date.now()
        }

        const cotResult = parseCOTContent(assistantMessage.content)
        assistantMessage.isThinking = cotResult.isThinking

        if (cotResult.hasValidThinkBlock && !thinkingProcessed.current) {
          if (thinkingStartTime.current && !assistantMessage.thinkingTime) {
            const duration = (Date.now() - thinkingStartTime.current) / 1000
            assistantMessage.thinkingTime = parseFloat(duration.toFixed(2))
          }
          thinkingProcessed.current = true
        }

        assistantMessage.thinkingContent = cotResult.thinkingContent
        if (cotResult.isThinking) {
          assistantMessage.displayContent = ''
        } else {
          assistantMessage.displayContent = cotResult.displayContent || assistantMessage.content
        }

        const mermaidBlockRegex = /```mermaid\s+([\s\S]+?)```/g
        let mermaidRendered = false
        let match
        while ((match = mermaidBlockRegex.exec(assistantMessage.content)) !== null) {
          if (match[1] && match[1].trim().length > 10) {
            mermaidRendered = true
            break
          }
        }
        assistantMessage.mermaidRendered = mermaidRendered
        assistantMessage.latexRendered = detectLatexCompleteness(assistantMessage.content)

        // Force immediate state update for streaming using requestAnimationFrame
        // This ensures React doesn't batch the updates and displays chunks immediately
        requestAnimationFrame(() => {
          setMessages((prev) => {
            const newMessages = [...prev]
            const lastMessage = newMessages[newMessages.length - 1]
            if (lastMessage && lastMessage.id === assistantMessage.id) {
              // Create a completely new object to trigger re-render
              newMessages[newMessages.length - 1] = {
                ...lastMessage,
                content: assistantMessage.content,
                thinkingContent: assistantMessage.thinkingContent,
                displayContent: assistantMessage.displayContent,
                isThinking: assistantMessage.isThinking,
                isError: isError,
                mermaidRendered: assistantMessage.mermaidRendered,
                latexRendered: assistantMessage.latexRendered,
                thinkingTime: assistantMessage.thinkingTime,
                references: assistantMessage.references // Preserve references
              }
            }
            return newMessages
          })
        })

        // Use requestAnimationFrame for smoother scrolling during streaming
        if (shouldFollowScrollRef.current) {
          requestAnimationFrame(() => {
            scrollToBottom()
          })
        }
      }

      const state = useSettingsStore.getState()
      if (state.querySettings.user_prompt && state.querySettings.user_prompt.trim()) {
        state.addUserPromptToHistory(state.querySettings.user_prompt.trim())
      }

      const effectiveMode = modeOverride || state.querySettings.mode
      const configuredHistoryTurns = state.querySettings.history_turns || 0
      const effectiveHistoryTurns = (effectiveMode === 'bypass' && configuredHistoryTurns === 0)
        ? 3
        : configuredHistoryTurns

      // Force streaming to true for chatbot (always use streaming endpoint)
      const queryParams = {
        ...state.querySettings,
        query: actualQuery,
        stream: true, // Always force streaming for chatbot dialog
        include_references: true, // Always include references for hyperlinks
        response_type: 'Multiple Paragraphs',
        conversation_history: effectiveHistoryTurns > 0
          ? prevMessages
            .filter((m) => m.isError !== true)
            .slice(-effectiveHistoryTurns * 2)
            .map((m) => ({ role: m.role, content: m.content }))
          : [],
        ...(modeOverride ? { mode: modeOverride } : {})
      }

      // Debug logging for stream setting
      console.log('[ChatBotDialog] Stream setting forced to true for chatbot. Original querySettings.stream:', state.querySettings.stream)

      try {
        // Always use streaming endpoint for chatbot
        let errorMessage = ''
        await queryTextStream(
            queryParams,
            updateAssistantMessage,
            (error) => {
              errorMessage += error
            },
            (references) => {
              // Store references in the assistant message
              assistantMessage.references = references
              
              // Debug logging (always enabled for troubleshooting)
              console.log('[ChatBotDialog] References received:', references)
              console.log('[ChatBotDialog] References count:', references?.length)
              if (references && references.length > 0) {
                console.log('[ChatBotDialog] First reference:', references[0])
                console.log('[ChatBotDialog] First reference hyperlink:', references[0]?.hyperlink)
              }
              
              setMessages((prev) => {
                const newMessages = [...prev]
                const lastMessage = newMessages[newMessages.length - 1]
                if (lastMessage && lastMessage.id === assistantMessage.id) {
                  // Create new object to trigger re-render
                  newMessages[newMessages.length - 1] = {
                    ...lastMessage,
                    references: references
                  }
                }
                return newMessages
              })
            }
          )
        if (errorMessage) {
          if (assistantMessage.content) {
            errorMessage = assistantMessage.content + '\n' + errorMessage
          }
          updateAssistantMessage(errorMessage, true)
        }
      } catch (err) {
        updateAssistantMessage(`${t('retrievePanel.retrieval.error')}\n${errorMessage(err)}`, true)
      } finally {
        setIsLoading(false)
        isReceivingResponseRef.current = false

        try {
          const finalCotResult = parseCOTContent(assistantMessage.content)
          assistantMessage.isThinking = false

          if (finalCotResult.hasValidThinkBlock && thinkingStartTime.current && !assistantMessage.thinkingTime) {
            const duration = (Date.now() - thinkingStartTime.current) / 1000
            assistantMessage.thinkingTime = parseFloat(duration.toFixed(2))
          }

          if (finalCotResult.displayContent !== undefined) {
            assistantMessage.displayContent = finalCotResult.displayContent
          }
        } catch (error) {
          console.error('Error in final COT state validation:', error)
          assistantMessage.isThinking = false
        } finally {
          thinkingStartTime.current = null
        }
      }
    },
    [inputValue, isLoading, messages, t, scrollToBottom]
  )

  const handleKeyDown = useCallback((e: React.KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && e.shiftKey) {
      e.preventDefault()
      const target = e.target as HTMLInputElement | HTMLTextAreaElement
      const start = target.selectionStart || 0
      const end = target.selectionEnd || 0
      const newValue = inputValue.slice(0, start) + '\n' + inputValue.slice(end)
      setInputValue(newValue)
    } else if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSubmit(e as any)
    }
  }, [inputValue, handleSubmit])

  const clearMessages = useCallback(() => {
    setMessages([])
    // Clear localStorage when clearing messages
    try {
      localStorage.removeItem(CHATBOT_HISTORY_KEY)
    } catch (error) {
      console.error('Error clearing chatbot history:', error)
    }
  }, [])

  const handleCopyMessage = useCallback(async (message: MessageWithError) => {
    let contentToCopy = ''
    if (message.role === 'user') {
      contentToCopy = message.content || ''
    } else {
      const finalDisplayContent = message.displayContent !== undefined
        ? message.displayContent
        : (message.content || '')
      contentToCopy = finalDisplayContent
    }

    if (!contentToCopy.trim()) {
      toast.error(t('retrievePanel.chatMessage.copyEmpty', 'No content to copy'))
      return
    }

    try {
      const result = await copyToClipboard(contentToCopy)
      if (result.success) {
        toast.success(t('retrievePanel.chatMessage.copySuccess', 'Content copied to clipboard'))
      } else {
        toast.error(t('retrievePanel.chatMessage.copyFailed', 'Failed to copy content'))
      }
    } catch (err) {
      toast.error(t('retrievePanel.chatMessage.copyError', 'Copy operation failed'))
    }
  }, [t])

  useEffect(() => {
    const container = messagesContainerRef.current
    if (!container) return

    const handleScroll = throttle(() => {
      if (container) {
        const isAtBottom = container.scrollHeight - container.scrollTop - container.clientHeight < 20
        if (isAtBottom) {
          shouldFollowScrollRef.current = true
        } else if (!isReceivingResponseRef.current) {
          shouldFollowScrollRef.current = false
        }
      }
    }, 30)

    container.addEventListener('scroll', handleScroll as EventListener)
    return () => {
      container.removeEventListener('scroll', handleScroll as EventListener)
    }
  }, [])

  const debouncedMessages = useDebounce(messages, 150)
  useEffect(() => {
    if (shouldFollowScrollRef.current) {
      scrollToBottom()
    }
  }, [debouncedMessages, scrollToBottom])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl h-[85vh] flex flex-col p-0">
        <DialogHeader className="px-6 pt-6 pb-4 border-b">
          <div className="flex items-center gap-4">
            <img
              src={`${webuiPrefix}chatbot-logo.png`}
              alt="Toastmasters Chatbot"
              className="h-16 w-16 object-contain rounded-full flex-shrink-0"
              onError={(e) => {
                const target = e.target as HTMLImageElement
                target.style.display = 'none'
              }}
            />
            <div className="flex-1">
              <DialogTitle className="text-xl font-semibold">
                D121 Toastmasters Assistant
              </DialogTitle>
              <p className="text-sm text-muted-foreground mt-1">
                Your friendly knowledge assistant for all things Toastmasters
              </p>
            </div>
          </div>
        </DialogHeader>
        <div className="flex-1 flex flex-col gap-4 px-6 pb-6 overflow-hidden min-h-0">
          <div className="relative flex-1 min-h-0">
            <div
              ref={messagesContainerRef}
              className="absolute inset-0 flex flex-col overflow-auto rounded-lg border p-2 bg-primary-foreground/60"
            >
              <div className="flex min-h-0 flex-1 flex-col gap-2">
                {messages.length === 0 ? (
                  <div className="flex h-full items-center justify-center">
                    <div className="text-center space-y-3 px-4">
                      <p className="text-lg font-semibold text-foreground">
                        Welcome! I'm the D121 Toastmasters Chatbot.
                      </p>
                      <p className="text-muted-foreground">
                        How can I help you today?
                      </p>
                    </div>
                  </div>
                ) : (
                  messages.map((message) => (
                    <div
                      key={message.id}
                      className={`flex ${message.role === 'user' ? 'justify-end' : 'justify-start'} items-end gap-2`}
                    >
                      {message.role === 'user' && (
                        <Button
                          onClick={() => handleCopyMessage(message)}
                          className="mb-2 size-6 rounded-md opacity-60 transition-opacity hover:opacity-100 shrink-0"
                          tooltip={t('retrievePanel.chatMessage.copyTooltip')}
                          variant="ghost"
                          size="icon"
                        >
                          <CopyIcon className="size-4" />
                        </Button>
                      )}
                      <ChatMessage message={message} isTabActive={true} />
                      {message.role === 'assistant' && (
                        <Button
                          onClick={() => handleCopyMessage(message)}
                          className="mb-2 size-6 rounded-md opacity-60 transition-opacity hover:opacity-100 shrink-0"
                          tooltip={t('retrievePanel.chatMessage.copyTooltip')}
                          variant="ghost"
                          size="icon"
                        >
                          <CopyIcon className="size-4" />
                        </Button>
                      )}
                    </div>
                  ))
                )}
                <div ref={messagesEndRef} className="pb-1" />
              </div>
            </div>
          </div>

          <form
            onSubmit={handleSubmit}
            className="flex shrink-0 items-center gap-2"
            autoComplete="on"
          >
            <input type="submit" style={{ display: 'none' }} tabIndex={-1} />
            <Button
              type="button"
              variant="outline"
              onClick={clearMessages}
              disabled={isLoading}
              size="sm"
            >
              <EraserIcon />
              {t('retrievePanel.retrieval.clear')}
            </Button>
            <div className="flex-1 relative">
              <label htmlFor="chatbot-input" className="sr-only">
                Ask me anything about Toastmasters...
              </label>
              {hasMultipleLines ? (
                <Textarea
                  ref={inputRef as React.RefObject<HTMLTextAreaElement>}
                  id="chatbot-input"
                  autoComplete="on"
                  className="w-full min-h-[40px] max-h-[120px] overflow-y-auto"
                  value={inputValue}
                  onChange={handleChange}
                  onKeyDown={handleKeyDown}
                  placeholder="Ask me anything about Toastmasters..."
                  disabled={isLoading}
                  rows={1}
                  style={{
                    resize: 'none',
                    height: 'auto',
                    minHeight: '40px',
                    maxHeight: '120px'
                  }}
                />
              ) : (
                <Input
                  ref={inputRef as React.RefObject<HTMLInputElement>}
                  id="chatbot-input"
                  autoComplete="on"
                  className="w-full"
                  value={inputValue}
                  onChange={handleChange}
                  onKeyDown={handleKeyDown}
                  placeholder="Ask me anything about Toastmasters..."
                  disabled={isLoading}
                />
              )}
              {inputError && (
                <div className="absolute left-0 top-full mt-1 text-xs text-red-500">{inputError}</div>
              )}
            </div>
            <Button type="submit" variant="default" disabled={isLoading} size="sm">
              <SendIcon />
              {t('retrievePanel.retrieval.send')}
            </Button>
          </form>
        </div>
      </DialogContent>
    </Dialog>
  )
}

