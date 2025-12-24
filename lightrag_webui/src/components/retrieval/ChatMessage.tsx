import { ReactNode, useEffect, useMemo, useRef, memo, useState } from 'react' // Import useMemo
import { Message, ReferenceItem } from '@/api/lightrag' // Import ReferenceItem
import useTheme from '@/hooks/useTheme'
import { cn } from '@/lib/utils'
import { backendBaseUrl } from '@/lib/constants' // Import backendBaseUrl for hyperlink conversion

import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import rehypeReact from 'rehype-react'
import rehypeRaw from 'rehype-raw'
import remarkMath from 'remark-math'
import mermaid from 'mermaid'
import { remarkFootnotes } from '@/utils/remarkFootnotes'


import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter'
import { oneLight, oneDark } from 'react-syntax-highlighter/dist/cjs/styles/prism'

import { LoaderIcon, ChevronDownIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'

// KaTeX configuration options interface
interface KaTeXOptions {
  errorColor?: string;
  throwOnError?: boolean;
  displayMode?: boolean;
  strict?: boolean;
  trust?: boolean;
  errorCallback?: (error: string, latex: string) => void;
}

import { ReferenceItem } from '@/api/lightrag'

export type MessageWithError = Message & {
  id: string // Unique identifier for stable React keys
  isError?: boolean
  isThinking?: boolean // Flag to indicate if the message is in a "thinking" state
  /**
   * Indicates if the mermaid diagram in this message has been rendered.
   * Used to persist the rendering state across updates and prevent flickering.
   */
  mermaidRendered?: boolean
  /**
   * Indicates if the LaTeX formulas in this message are complete and ready for rendering.
   * Used to prevent red error text during streaming of incomplete LaTeX formulas.
   */
  latexRendered?: boolean
  references?: ReferenceItem[]
}

// Restore original component definition and export
export const ChatMessage = ({
  message,
  isTabActive = true
}: {
  message: MessageWithError
  isTabActive?: boolean
}) => {
  const { t } = useTranslation()
  const { theme } = useTheme()
  const [katexPlugin, setKatexPlugin] = useState<((options?: KaTeXOptions) => any) | null>(null)
  const [isThinkingExpanded, setIsThinkingExpanded] = useState<boolean>(false)

  // Directly use props passed from the parent.
  const { thinkingContent, displayContent, thinkingTime, isThinking } = message

  // Reset expansion state when new thinking starts
  useEffect(() => {
    if (isThinking) {
      // When thinking starts, always reset to collapsed state
      setIsThinkingExpanded(false)
    }
  }, [isThinking, message.id])

  // The content to display is now non-ambiguous.
  const finalThinkingContent = thinkingContent
  // For user messages, displayContent will be undefined, so we fall back to content.
  // For assistant messages, we prefer displayContent but fallback to content for backward compatibility
  const finalDisplayContent = message.role === 'user'
    ? message.content
    : (displayContent !== undefined ? displayContent : (message.content || ''))

  // Load KaTeX rehype plugin dynamically
  // Note: KaTeX extensions (mhchem, copy-tex) are imported statically in main.tsx
  useEffect(() => {
    const loadKaTeX = async () => {
      try {
        const { default: rehypeKatex } = await import('rehype-katex');
        setKatexPlugin(() => rehypeKatex);
      } catch (error) {
        console.error('Failed to load KaTeX plugin:', error);
        setKatexPlugin(null);
      }
    };

    loadKaTeX();
  }, []);

  // Helper function to normalize hyperlink format (backward compatibility)
  // Converts old ?page=X format to #page=X format for browser PDF compatibility
  const normalizeHyperlink = (url: string): string => {
    try {
      // Check if URL has ?page=X query parameter (old format)
      // Handle both relative and absolute URLs
      const baseUrl = url.startsWith('/') 
        ? `${window.location.protocol}//${window.location.host}${url}`
        : url.startsWith('http')
        ? url
        : `${window.location.origin}${url.startsWith('/') ? '' : '/'}${url}`
      
      const urlObj = new URL(baseUrl)
      const pageParam = urlObj.searchParams.get('page')
      
      if (pageParam) {
        // Remove page from query params
        urlObj.searchParams.delete('page')
        
        // Add as hash fragment (browser-compatible format)
        // If hash already exists, preserve it, otherwise add #page=X
        if (!urlObj.hash || !urlObj.hash.includes('page=')) {
          urlObj.hash = `#page=${pageParam}`
        }
        
        // Return the normalized URL (relative path for same-origin, full URL for external)
        return url.startsWith('/') 
          ? urlObj.pathname + urlObj.search + urlObj.hash
          : urlObj.toString()
      }
    } catch (e) {
      // If URL parsing fails, return original URL
      console.warn('[ChatMessage] Failed to normalize hyperlink:', url, e)
    }
    
    return url
  }

  const mainMarkdownComponents = useMemo(() => ({
    code: (props: any) => {
      const { inline, className, children, ...restProps } = props;
      const match = /language-(\w+)/.exec(className || '');
      const language = match ? match[1] : undefined;

      // Handle math blocks ($$...$$) - provide better container and styling
      if (language === 'math' && !inline) {
        return (
          <div className="katex-display-wrapper my-4 overflow-x-auto">
            <div className="text-current">{children}</div>
          </div>
        );
      }

      // Handle inline math ($...$) - ensure proper inline display
      if (language === 'math' && inline) {
        return (
          <span className="katex-inline-wrapper">
            <span className="text-current">{children}</span>
          </span>
        );
      }

      // Handle all other code (inline and block)
      return (
        <CodeHighlight
          inline={inline}
          className={className}
          {...restProps}
          renderAsDiagram={message.mermaidRendered ?? false}
          messageRole={message.role}
        >
          {children}
        </CodeHighlight>
      );
    },
    p: ({ children }: { children?: ReactNode }) => <div className="my-2">{children}</div>,
    h1: ({ children }: { children?: ReactNode }) => <h1 className="text-xl font-bold mt-4 mb-2">{children}</h1>,
    h2: ({ children }: { children?: ReactNode }) => <h2 className="text-lg font-bold mt-4 mb-2">{children}</h2>,
    h3: ({ children }: { children?: ReactNode }) => <h3 className="text-base font-bold mt-3 mb-2">{children}</h3>,
    h4: ({ children }: { children?: ReactNode }) => <h4 className="text-base font-semibold mt-3 mb-2">{children}</h4>,
    ul: ({ children }: { children?: ReactNode }) => <ul className="list-disc pl-5 my-2">{children}</ul>,
    ol: ({ children }: { children?: ReactNode }) => <ol className="list-decimal pl-5 my-2">{children}</ol>,
    li: ({ children }: { children?: ReactNode }) => {
      // Helper function to recursively extract text from React nodes
      // Handles all ReactMarkdown node types: text nodes, paragraph nodes, etc.
      const extractText = (node: ReactNode): string => {
        if (typeof node === 'string') {
          return node
        }
        if (typeof node === 'number') {
          return String(node)
        }
        if (node === null || node === undefined) {
          return ''
        }
        if (Array.isArray(node)) {
          return node.map(extractText).join('')
        }
        if (typeof node === 'object') {
          // Handle React elements
          if ('props' in node && node.props) {
            // Extract children from props
            if (node.props.children !== undefined) {
              return extractText(node.props.children)
            }
          }
          // Handle other object types that might contain text
          if ('children' in node && (node as any).children) {
            return extractText((node as any).children)
          }
        }
        return ''
      }
      
      // Extract full text content from children
      const content = extractText(children).trim()
      
      // Debug logging (always enabled for troubleshooting)
      if (content) {
        const isCitationLike = /^\s*[-*]\s*\[\d+\]/.test(content)
        if (isCitationLike) {
          console.log('[ChatMessage] Citation handler - extracted content:', content)
          console.log('[ChatMessage] Citation handler - children type:', typeof children)
          console.log('[ChatMessage] Citation handler - message.references:', message.references)
        }
      }
      
        // Match citations with optional * or - prefix, and handle page numbers
        // Pattern: `- [2] 202511-Toastmaster.pdf (p. 22-23)` or `* [1] Document (pp. 5-7)` or `[1] Document (p. 24)`
        // Also handle: `- [2] 202511-Toastmaster.pdf (p. 24-25)` (with dash in page range)
        const citationPattern = /^\s*[-*]?\s*\[(\d+)\]\s*(.+?)(?:\s*\(p\.\s*(\d+)(?:-(\d+))?\)|\s*\(pp\.\s*(\d+)-(\d+)\))?\s*$/
        const match = content.match(citationPattern)
      
      if (match) {
        const [, refId, docTitle, singlePage, singlePageEnd, startPage, endPage] = match
        
        // Handle both (p. X) and (p. X-Y) formats
        const pageNum = singlePage || startPage
        const pageEnd = singlePageEnd || endPage
        const pageInfo = pageNum 
          ? (pageEnd ? ` (pp. ${pageNum}-${pageEnd})` : ` (p. ${pageNum})`)
          : ''
        // Remove asterisk prefix - only use dash for list items
        const prefix = '-'
        
        // Try to find reference in message.references to get hyperlink
        const references = message.references || []
        const reference = references.find((ref) => ref.reference_id === refId)
        
        // Debug logging (always enabled for troubleshooting)
        console.log('[ChatMessage] Citation matched - refId:', refId, 'pageNum:', pageNum)
        console.log('[ChatMessage] Available references:', references.map(r => ({ id: r.reference_id, file: r.file_path, hasLink: !!r.hyperlink })))
        console.log('[ChatMessage] Reference found:', !!reference)
        if (reference) {
          console.log('[ChatMessage] Reference data:', { 
            reference_id: reference.reference_id, 
            file_path: reference.file_path, 
            hyperlink: reference.hyperlink,
            page_numbers: reference.page_numbers 
          })
        }
        
        // Use hyperlink from reference if available
        // The backend provides hyperlink in the format: /documents/{doc_id}/view (without page parameter)
        let hyperlink = reference?.hyperlink
        
        // If no hyperlink but we have a reference, we can't construct it without doc_id
        // The hyperlink should always come from the backend
        if (!hyperlink) {
          console.warn('[ChatMessage] No hyperlink found for reference:', refId, 'reference:', reference)
          // Fallback: create a placeholder link (this shouldn't happen if backend is working correctly)
          hyperlink = `#ref-${refId}`
        } else {
          // Convert relative URL to absolute URL using backend base URL
          if (hyperlink.startsWith('/')) {
            // Remove /api prefix if present (legacy support)
            if (hyperlink.startsWith('/api/documents/')) {
              hyperlink = hyperlink.replace('/api/documents/', '/documents/')
            }
            // Relative path - prepend backend base URL
            hyperlink = `${backendBaseUrl}${hyperlink}`
            console.log('[ChatMessage] Converted relative hyperlink to absolute:', hyperlink)
          }
          // If it's already a full URL, use it as-is
          
          // Extract page number from citation and add as query parameter
          // Use query parameters (?page=X) for server compatibility with presigned URLs
          if (pageNum && hyperlink.includes('/documents/') && hyperlink.includes('/view')) {
            try {
              const urlObj = new URL(hyperlink)
              // Remove any existing page parameter or hash fragment
              urlObj.searchParams.set('page', pageNum)
              urlObj.hash = '' // Remove hash fragments
              hyperlink = urlObj.toString()
            } catch (e) {
              // If URL parsing fails, append page as query parameter manually
              const separator = hyperlink.includes('?') ? '&' : '?'
              // Remove hash fragment if present before adding query param
              const hashIndex = hyperlink.indexOf('#')
              const baseUrl = hashIndex !== -1 ? hyperlink.substring(0, hashIndex) : hyperlink
              hyperlink = `${baseUrl}${separator}page=${pageNum}`
            }
          }
          
          // Add JWT token to hyperlink for authentication
          const token = localStorage.getItem('LIGHTRAG-API-TOKEN')
          if (token && hyperlink.includes('/documents/') && hyperlink.includes('/view')) {
            try {
              const urlObj = new URL(hyperlink)
              urlObj.searchParams.set('token', token)
              hyperlink = urlObj.toString()
            } catch (e) {
              // If URL parsing fails, append token manually
              const separator = hyperlink.includes('?') ? '&' : '?'
              hyperlink = `${hyperlink}${separator}token=${encodeURIComponent(token)}`
            }
          }
        }
        
        return (
          <li className="my-1">
            <span className="text-foreground">
              {prefix} [
              <a
                href={hyperlink}
                target="_blank"
                rel="noopener noreferrer"
                className="text-primary hover:underline font-medium cursor-pointer"
                onClick={(e) => {
                  e.preventDefault()
                  window.open(hyperlink, '_blank', 'noopener,noreferrer')
                }}
              >
                {refId}
              </a>
              ] {docTitle}{pageInfo}
            </span>
          </li>
        )
      }
      
      // Regular list item
      return <li className="my-1">{children}</li>
    },
    a: ({ href, children }: { href?: string; children?: ReactNode }) => {
      // Check if it's a citation link (e.g., [1])
      const citationMatch = children && Array.isArray(children) && typeof children[0] === 'string'
        ? children[0].match(/^\[(\d+)\]$/)
        : null;

      if (citationMatch && message.references) {
        const refId = citationMatch[1];
        const reference = message.references.find((ref) => ref.reference_id === refId);
        if (reference && reference.hyperlink) {
          // Convert relative URL to absolute URL
          let fullHyperlink = reference.hyperlink
          if (fullHyperlink.startsWith('/')) {
            // Remove /api prefix if present (legacy support)
            if (fullHyperlink.startsWith('/api/documents/')) {
              fullHyperlink = fullHyperlink.replace('/api/documents/', '/documents/')
            }
            fullHyperlink = `${backendBaseUrl}${fullHyperlink}`
          }
          
          // Normalize hyperlink: convert old ?page=X format to #page=X (backward compatibility)
          fullHyperlink = normalizeHyperlink(fullHyperlink)
          
          // Add JWT token to hyperlink for authentication
          // IMPORTANT: Query parameters must come BEFORE hash fragments in URLs
          const token = localStorage.getItem('LIGHTRAG-API-TOKEN')
          if (token && fullHyperlink.includes('/documents/') && fullHyperlink.includes('/view')) {
            // Check if URL has a hash fragment
            const hashIndex = fullHyperlink.indexOf('#')
            if (hashIndex !== -1) {
              // Extract base URL and hash fragment
              const baseUrl = fullHyperlink.substring(0, hashIndex)
              const hashFragment = fullHyperlink.substring(hashIndex)
              // Add token to base URL (before hash)
              const separator = baseUrl.includes('?') ? '&' : '?'
              fullHyperlink = `${baseUrl}${separator}token=${encodeURIComponent(token)}${hashFragment}`
            } else {
              // No hash fragment, add token normally
              const separator = fullHyperlink.includes('?') ? '&' : '?'
              fullHyperlink = `${fullHyperlink}${separator}token=${encodeURIComponent(token)}`
            }
          }
          
          return (
            <a
              href={fullHyperlink}
              target="_blank"
              rel="noopener noreferrer"
              className="text-blue-500 hover:underline dark:text-blue-400 cursor-pointer"
              title={`${reference.file_path}${reference.page_numbers && reference.page_numbers.length > 0 ? ` (p. ${reference.page_numbers.join(', ')})` : ''}`}
              onClick={(e) => {
                e.preventDefault()
                console.log('[ChatMessage] Opening citation hyperlink:', fullHyperlink)
                window.open(fullHyperlink, '_blank', 'noopener,noreferrer')
              }}
            >
              {children}
            </a>
          );
        }
      }
      // Default anchor tag for other links
      let fullHref = href
      if (href && href.startsWith('/')) {
        fullHref = `${backendBaseUrl}${href}`
      }
      return <a href={fullHref || href} target="_blank" rel="noopener noreferrer" className="text-blue-500 hover:underline dark:text-blue-400">{children}</a>;
    }
  }), [message.mermaidRendered, message.role, message.references]);

  const thinkingMarkdownComponents = useMemo(() => ({
    code: (props: any) => (<CodeHighlight {...props} renderAsDiagram={message.mermaidRendered ?? false} messageRole={message.role} />)
  }), [message.mermaidRendered, message.role]);

  return (
    <div
      className={`${
        message.role === 'user'
          ? 'max-w-[80%] bg-primary text-primary-foreground'
          : message.isError
            ? 'w-[95%] bg-red-100 text-red-600 dark:bg-red-950 dark:text-red-400'
            : 'w-[95%] bg-muted'
      } rounded-lg px-4 py-2`}
    >
      {/* Thinking process display - only for assistant messages */}
      {/* Always render to prevent layout shift when switching tabs */}
      {message.role === 'assistant' && (isThinking || thinkingTime !== null) && (
        <div className={cn(
          'mb-2',
          // Reduce visual priority in inactive tabs while maintaining layout
          !isTabActive && 'opacity-50'
        )}>
          <div
            className="flex items-center text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 transition-colors duration-200 text-sm cursor-pointer select-none"
            onClick={() => {
              // Allow expansion when there's thinking content, even during thinking process
              if (finalThinkingContent && finalThinkingContent.trim() !== '') {
                setIsThinkingExpanded(!isThinkingExpanded)
              }
            }}
          >
            {isThinking ? (
              <>
                {/* Only show spinner animation in active tab to save resources */}
                {isTabActive && <LoaderIcon className="mr-2 size-4 animate-spin" />}
                <span>{t('retrievePanel.chatMessage.thinking')}</span>
              </>
            ) : (
              typeof thinkingTime === 'number' && <span>{t('retrievePanel.chatMessage.thinkingTime', { time: thinkingTime })}</span>
            )}
            {/* Show chevron when there's thinking content, even during thinking process */}
            {finalThinkingContent && finalThinkingContent.trim() !== '' && <ChevronDownIcon className={`ml-2 size-4 shrink-0 transition-transform ${isThinkingExpanded ? 'rotate-180' : ''}`} />}
          </div>
          {/* Show thinking content when expanded and content exists, even during thinking process */}
          {isThinkingExpanded && finalThinkingContent && finalThinkingContent.trim() !== '' && (
            <div className="mt-2 pl-4 border-l-2 border-primary/20 dark:border-primary/40 text-sm prose dark:prose-invert max-w-none break-words prose-p:my-1 prose-headings:my-2 [&_sup]:text-[0.75em] [&_sup]:align-[0.1em] [&_sup]:leading-[0] [&_sub]:text-[0.75em] [&_sub]:align-[-0.2em] [&_sub]:leading-[0] [&_mark]:bg-yellow-200 [&_mark]:dark:bg-yellow-800 [&_u]:underline [&_del]:line-through [&_ins]:underline [&_ins]:decoration-green-500 [&_.footnotes]:mt-6 [&_.footnotes]:pt-3 [&_.footnotes]:border-t [&_.footnotes]:border-border [&_.footnotes_ol]:text-xs [&_.footnotes_li]:my-0.5 [&_a[href^='#fn']]:text-primary [&_a[href^='#fn']]:no-underline [&_a[href^='#fn']]:hover:underline [&_a[href^='#fnref']]:text-primary [&_a[href^='#fnref']]:no-underline [&_a[href^='#fnref']]:hover:underline text-foreground">
              {isThinking && (
                <div className="mb-2 text-xs text-gray-400 dark:text-gray-300 italic">
                  {t('retrievePanel.chatMessage.thinkingInProgress', 'Thinking in progress...')}
                </div>
              )}
              <ReactMarkdown
                remarkPlugins={[remarkGfm, remarkFootnotes, remarkMath]}
                rehypePlugins={[
                  rehypeRaw,
                  ...((katexPlugin && (message.latexRendered ?? true)) ? [[katexPlugin, {
                    errorColor: theme === 'dark' ? '#ef4444' : '#dc2626',
                    throwOnError: false,
                    displayMode: false,
                    strict: false,
                    trust: true,
                    // Add silent error handling to avoid console noise
                    errorCallback: (error: string, latex: string) => {
                      // Only show detailed errors in development environment
                      if (process.env.NODE_ENV === 'development') {
                        console.warn('KaTeX rendering error in thinking content:', error, 'for LaTeX:', latex);
                      }
                    }
                  }] as any] : []),
                  rehypeReact
                ]}
                skipHtml={false}
                components={thinkingMarkdownComponents}
              >
                {finalThinkingContent}
              </ReactMarkdown>
            </div>
          )}
        </div>
      )}
      {/* Main content display */}
      {finalDisplayContent && (
        <div className="relative">
          <ReactMarkdown
            className={`prose dark:prose-invert max-w-none text-sm break-words prose-headings:mt-4 prose-headings:mb-2 prose-p:my-2 prose-ul:my-2 prose-ol:my-2 prose-li:my-1 [&_.katex]:text-current [&_.katex-display]:my-4 [&_.katex-display]:max-w-full [&_.katex-display_>.base]:overflow-x-auto [&_sup]:text-[0.75em] [&_sup]:align-[0.1em] [&_sup]:leading-[0] [&_sub]:text-[0.75em] [&_sub]:align-[-0.2em] [&_sub]:leading-[0] [&_mark]:bg-yellow-200 [&_mark]:dark:bg-yellow-800 [&_u]:underline [&_del]:line-through [&_ins]:underline [&_ins]:decoration-green-500 [&_.footnotes]:mt-8 [&_.footnotes]:pt-4 [&_.footnotes]:border-t [&_.footnotes_ol]:text-sm [&_.footnotes_li]:my-1 ${
              message.role === 'user' ? 'text-primary-foreground' : 'text-foreground'
            } ${
              message.role === 'user'
                ? '[&_.footnotes]:border-primary-foreground/30 [&_a[href^="#fn"]]:text-primary-foreground [&_a[href^="#fn"]]:no-underline [&_a[href^="#fn"]]:hover:underline [&_a[href^="#fnref"]]:text-primary-foreground [&_a[href^="#fnref"]]:no-underline [&_a[href^="#fnref"]]:hover:underline'
                : '[&_.footnotes]:border-border [&_a[href^="#fn"]]:text-primary [&_a[href^="#fn"]]:no-underline [&_a[href^="#fn"]]:hover:underline [&_a[href^="#fnref"]]:text-primary [&_a[href^="#fnref"]]:no-underline [&_a[href^="#fnref"]]:hover:underline'
            }`}
            remarkPlugins={[remarkGfm, remarkFootnotes, remarkMath]}
            rehypePlugins={[
              rehypeRaw,
              ...((katexPlugin && (message.latexRendered ?? true)) ? [[
                katexPlugin,
                {
                  errorColor: theme === 'dark' ? '#ef4444' : '#dc2626',
                  throwOnError: false,
                  displayMode: false,
                  strict: false,
                  trust: true,
                  // Add silent error handling to avoid console noise
                  errorCallback: (error: string, latex: string) => {
                    // Only show detailed errors in development environment
                    if (process.env.NODE_ENV === 'development') {
                      console.warn('KaTeX rendering error in main content:', error, 'for LaTeX:', latex);
                    }
                  }
                }
              ] as any] : []),
              rehypeReact
            ]}
            skipHtml={false}
            components={mainMarkdownComponents}
          >
            {finalDisplayContent}
          </ReactMarkdown>
        </div>
      )}
      {/* Loading indicator - only show in active tab */}
      {isTabActive && (() => {
        // More comprehensive loading state check
        const hasVisibleContent = finalDisplayContent && finalDisplayContent.trim() !== '';
        const isLoadingState = !hasVisibleContent && !isThinking && !thinkingTime;
        return isLoadingState && <LoaderIcon className="animate-spin duration-2000" />
      })()}
    </div>
  )
}

// Remove the incorrect memo export line

interface CodeHighlightProps {
  inline?: boolean
  className?: string
  children?: ReactNode
  renderAsDiagram?: boolean // Flag to indicate if rendering as diagram should be attempted
  messageRole?: 'user' | 'assistant' // Message role for context-aware styling
}



// Check if it is a large JSON
const isLargeJson = (language: string | undefined, content: string | undefined): boolean => {
  if (!content || language !== 'json') return false;
  return content.length > 5000; // JSON larger than 5KB is considered large JSON
};

// Memoize the CodeHighlight component
const CodeHighlight = memo(({ inline, className, children, renderAsDiagram = false, messageRole, ...props }: CodeHighlightProps) => {
  const { theme } = useTheme();
  const [hasRendered, setHasRendered] = useState(false); // State to track successful render
  const match = className?.match(/language-(\w+)/);
  const language = match ? match[1] : undefined;
  const mermaidRef = useRef<HTMLDivElement>(null);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null); // Use ReturnType for better typing

  // Get the content string, check if it is a large JSON
  const contentStr = String(children || '').replace(/\n$/, '');
  const isLargeJsonBlock = isLargeJson(language, contentStr);

  // Handle Mermaid rendering with debounce
  useEffect(() => {
    // Effect should run when renderAsDiagram becomes true or hasRendered changes.
    // The actual rendering logic inside checks language and hasRendered state.
    if (renderAsDiagram && !hasRendered && language === 'mermaid' && mermaidRef.current) {
      const container = mermaidRef.current; // Capture ref value

      // Clear previous timer if dependencies change before timeout (e.g., renderAsDiagram flips quickly)
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }

      debounceTimerRef.current = setTimeout(() => {
        if (!container) return; // Container might have unmounted

        // Double check hasRendered state inside timeout, in case it changed rapidly
        if (hasRendered) return;

        try {
          // Initialize mermaid config
          mermaid.initialize({
            startOnLoad: false,
            theme: theme === 'dark' ? 'dark' : 'default',
            securityLevel: 'loose',
            suppressErrorRendering: true,
          });

          // Show loading indicator
          container.innerHTML = '<div class="flex justify-center items-center p-4"><svg class="animate-spin h-5 w-5 text-primary" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path></svg></div>';

          // Preprocess mermaid content
          const rawContent = String(children).replace(/\n$/, '').trim();

          // Heuristic check for potentially complete graph definition
          const looksPotentiallyComplete = rawContent.length > 10 && (
            rawContent.startsWith('graph') ||
            rawContent.startsWith('sequenceDiagram') ||
            rawContent.startsWith('classDiagram') ||
            rawContent.startsWith('stateDiagram') ||
            rawContent.startsWith('gantt') ||
            rawContent.startsWith('pie') ||
            rawContent.startsWith('flowchart') ||
            rawContent.startsWith('erDiagram')
          );

          if (!looksPotentiallyComplete) {
            console.log('Mermaid content might be incomplete, skipping render attempt:', rawContent);
            // Optionally keep loading indicator or show a message
            // container.innerHTML = '<p class="text-sm text-muted-foreground">Waiting for complete diagram...</p>';
            return;
          }

          const processedContent = rawContent
            .split('\n')
            .map(line => {
              const trimmedLine = line.trim();
              if (trimmedLine.startsWith('subgraph')) {
                const parts = trimmedLine.split(' ');
                if (parts.length > 1) {
                  const title = parts.slice(1).join(' ').replace(/["']/g, '');
                  return `subgraph "${title}"`;
                }
              }
              return trimmedLine;
            })
            .filter(line => !line.trim().startsWith('linkStyle'))
            .join('\n');

          const mermaidId = `mermaid-${Date.now()}`;
          mermaid.render(mermaidId, processedContent)
            .then(({ svg, bindFunctions }) => {
              // Check ref and hasRendered state again inside async callback
              if (mermaidRef.current === container && !hasRendered) {
                container.innerHTML = svg;
                setHasRendered(true); // Mark as rendered successfully
                if (bindFunctions) {
                  try {
                    bindFunctions(container);
                  } catch (bindError) {
                    console.error('Mermaid bindFunctions error:', bindError);
                    container.innerHTML += '<p class="text-orange-500 text-xs">Diagram interactions might be limited.</p>';
                  }
                }
              } else if (mermaidRef.current !== container) {
                console.log('Mermaid container changed before rendering completed.');
              }
            })
            .catch(error => {
              console.error('Mermaid rendering promise error (debounced):', error);
              console.error('Failed content (debounced):', processedContent);
              if (mermaidRef.current === container) {
                const errorMessage = error instanceof Error ? error.message : String(error);
                const errorPre = document.createElement('pre');
                errorPre.className = 'text-red-500 text-xs whitespace-pre-wrap break-words';
                errorPre.textContent = `Mermaid diagram error: ${errorMessage}\n\nContent:\n${processedContent}`;
                container.innerHTML = '';
                container.appendChild(errorPre);
              }
            });

        } catch (error) {
          console.error('Mermaid synchronous error (debounced):', error);
          console.error('Failed content (debounced):', String(children));
          if (mermaidRef.current === container) {
            const errorMessage = error instanceof Error ? error.message : String(error);
            const errorPre = document.createElement('pre');
            errorPre.className = 'text-red-500 text-xs whitespace-pre-wrap break-words';
            errorPre.textContent = `Mermaid diagram setup error: ${errorMessage}`;
            container.innerHTML = '';
            container.appendChild(errorPre);
          }
        }
      }, 300); // Debounce delay
    }

    // Cleanup function to clear the timer on unmount or before re-running effect
    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
    };
  // Dependencies: renderAsDiagram ensures effect runs when diagram should be shown.
  // Dependencies include all values used inside the effect to satisfy exhaustive-deps.
  // The !hasRendered check prevents re-execution of render logic after success.
  }, [renderAsDiagram, hasRendered, language, children, theme]); // Add children and theme back

  // For large JSON, skip syntax highlighting completely and use a simple pre tag
  if (isLargeJsonBlock) {
    return (
      <pre className="whitespace-pre-wrap break-words bg-muted p-4 rounded-md overflow-x-auto text-sm font-mono">
        {contentStr}
      </pre>
    );
  }

  // Render based on language type
  // If it's a mermaid language block and rendering as diagram is not requested (e.g., incomplete stream), display as plain text
  if (language === 'mermaid' && !renderAsDiagram) {
    return (
      <SyntaxHighlighter
        style={theme === 'dark' ? oneDark : oneLight}
        PreTag="div"
        language="text" // Use text as language to avoid syntax highlighting errors
        {...props}
      >
        {contentStr}
      </SyntaxHighlighter>
    );
  }

  // If it's a mermaid language block and the message is complete, render as diagram
  if (language === 'mermaid') {
    // Container for Mermaid diagram
    return <div className="mermaid-diagram-container my-4 overflow-x-auto" ref={mermaidRef}></div>;
  }


  // ReactMarkdown determines inline vs block based on markdown syntax
  // Inline code: `code` (no className with language)
  // Block code: ```language (has className like "language-js")
  // If there's no language className and no explicit inline prop, it's likely inline code
  const isInline = inline ?? !className?.startsWith('language-');

  // Generate dynamic inline code styles based on message role and theme
  const getInlineCodeStyles = () => {
    if (messageRole === 'user') {
      // User messages have dark background (bg-primary), need light inline code
      return theme === 'dark'
        ? 'bg-primary-foreground/20 text-primary-foreground border border-primary-foreground/30'
        : 'bg-primary-foreground/20 text-primary-foreground border border-primary-foreground/30';
    } else {
      // Assistant messages have light background (bg-muted), need contrasting inline code
      return theme === 'dark'
        ? 'bg-muted-foreground/20 text-muted-foreground border border-muted-foreground/30'
        : 'bg-slate-200 text-slate-800 border border-slate-300';
    }
  };

  // Handle non-Mermaid code blocks
  return !isInline ? (
    <SyntaxHighlighter
      style={theme === 'dark' ? oneDark : oneLight}
      PreTag="div"
      language={language}
      {...props}
    >
      {contentStr}
    </SyntaxHighlighter>
  ) : (
    // Handle inline code with context-aware styling
    <code
      className={cn(
        className,
        'mx-1 rounded-sm px-1 py-0.5 font-mono text-sm',
        getInlineCodeStyles()
      )}
      {...props}
    >
      {children}
    </code>
  );
});

// Assign display name for React DevTools
CodeHighlight.displayName = 'CodeHighlight';
