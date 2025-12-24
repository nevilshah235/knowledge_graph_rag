# LightRAG Console Widget - Phase 1

A self-contained, console-pasteable chatbot widget that can be embedded on any website to interact with a locally running LightRAG API.

## Quick Start

1. **Copy the widget script**: Open `console-widget.js` and copy the entire contents.

2. **Paste into browser console**: Open any website, open the browser console (F12), and paste the script.

3. **Initialize the widget**:
   ```javascript
   window.LightRAGWidget.init({
     apiUrl: 'http://localhost:9621',
     apiKey: 'your-api-key'  // Optional - auto-loaded from localStorage if available
   });
   ```
   
   **Note**: The widget automatically loads API keys and tokens from localStorage if you've logged into the main LightRAG web UI on the same domain. For testing, you can also set credentials:
   ```javascript
   window.LightRAGWidget.setFromEnvFile({ LIGHTRAG_API_KEY: 'your-key' });
   ```

4. **Click the floating button** (bottom-right corner) to open the chat dialog.

## Configuration Options

```javascript
window.LightRAGWidget.init({
  apiUrl: 'http://localhost:9621',    // Required: Backend API URL
  apiKey: '',                          // Optional: API key for authentication
  token: '',                           // Optional: Bearer token for authentication
  title: 'LightRAG Chatbot',            // Optional: Dialog title
  position: 'bottom-right',             // Optional: Button position (bottom-right, bottom-left, top-right, top-left)
  primaryColor: '#10b981',              // Optional: Theme color (default: emerald green)
  mode: 'mix',                          // Optional: Query mode (naive, local, global, hybrid, mix, bypass)
  historyTurns: 3,                      // Optional: Number of conversation turns to include in context
  responseType: 'Multiple Paragraphs'   // Optional: Response format
});
```

## Usage Examples

### Basic Usage
```javascript
// Initialize with minimal config
window.LightRAGWidget.init({
  apiUrl: 'http://localhost:9621'
});

// Open chat programmatically
window.LightRAGWidget.open();

// Send a message programmatically
window.LightRAGWidget.sendMessage('What is machine learning?');

// Close chat
window.LightRAGWidget.close();
```

### Update Configuration
```javascript
// Update config after initialization
window.LightRAGWidget.updateConfig({
  primaryColor: '#3b82f6',  // Change to blue
  title: 'My Custom Chatbot'
});
```

### Get Current Configuration
```javascript
const config = window.LightRAGWidget.getConfig();
console.log(config);
```

### Remove Widget
```javascript
window.LightRAGWidget.destroy();
```

## API Methods

### `init(config)`
Initialize the widget with configuration options.

### `open()`
Programmatically open the chat dialog.

### `close()`
Programmatically close the chat dialog.

### `sendMessage(message?)`
Send a message. If no message is provided, uses the current input field value.

### `updateConfig(newConfig)`
Update widget configuration after initialization.

### `getConfig()`
Get the current configuration object.

### `destroy()`
Remove the widget from the page and clean up resources.

### `setCredentialsFromEnv(credentials)`
Set API key and token from environment variables (for testing).

```javascript
window.LightRAGWidget.setCredentialsFromEnv({
  apiKey: 'your-api-key',
  token: 'your-bearer-token'
});
```

### `setFromEnvFile(envVars)`
Set credentials from .env file format (for testing).

```javascript
// Simulate reading from .env file
window.LightRAGWidget.setFromEnvFile({
  LIGHTRAG_API_KEY: 'your-secure-api-key-here',
  LIGHTRAG_API_TOKEN: 'your-token-here'
});
```

## CORS Configuration

For the widget to work on external websites, the LightRAG backend must have CORS enabled.

### Development Setup

In your `.env` file:
```bash
CORS_ORIGINS=*
```

This allows requests from any origin (suitable for development and demos).

### Production Setup

For production, specify allowed origins:
```bash
CORS_ORIGINS=https://yourdomain.com,https://www.yourdomain.com
```

### Verify CORS Configuration

1. Start your LightRAG server
2. Check the server logs for CORS configuration
3. Test by pasting the widget script on a different website
4. If you see CORS errors, update `CORS_ORIGINS` in your `.env` file

## Features

- ✅ **Self-contained**: No external dependencies, all code in one file
- ✅ **Auto-credentials**: Automatically loads API keys and tokens from localStorage (if logged into main UI)
- ✅ **Streaming responses**: Real-time streaming of assistant responses
- ✅ **Message history**: Persists conversation history in localStorage
- ✅ **Markdown support**: Basic markdown rendering (headers, bold, italic, code blocks, links)
- ✅ **Reference links**: Displays source references with clickable links
- ✅ **Dark mode**: Automatically adapts to system preference
- ✅ **Responsive**: Works on desktop and mobile devices
- ✅ **Error handling**: User-friendly error messages
- ✅ **Keyboard shortcuts**: Enter to send, Shift+Enter for new line

## Browser Compatibility

- Chrome 63+ (2017)
- Firefox 57+ (2017)
- Safari 11+ (2017)
- Edge 79+ (2020)

Requires:
- `fetch` API
- `localStorage`
- `ReadableStream` (for streaming)

## Troubleshooting

### Widget doesn't appear
- Check browser console for errors
- Ensure the script was pasted completely
- Verify `window.LightRAGWidget` exists: `console.log(window.LightRAGWidget)`

### CORS errors
- Ensure `CORS_ORIGINS` is set in your `.env` file
- For development, use `CORS_ORIGINS=*`
- Restart the LightRAG server after changing CORS settings

### Authentication errors
- Verify API key or token is correct
- Check if authentication is required in your LightRAG setup
- Try accessing the API directly: `curl http://localhost:9621/health`

### Network errors
- Ensure the LightRAG server is running
- Verify the `apiUrl` is correct
- Check if the server is accessible from your browser

### Messages not saving
- Check browser console for localStorage errors
- Verify localStorage is enabled in your browser
- Some browsers disable localStorage in private/incognito mode

### Streaming not working
- Check browser console for errors
- Verify the API endpoint `/query/stream` is accessible
- Test with a direct API call to verify streaming works

## Security Considerations

⚠️ **Important**: This widget is designed for demos and development. For production use:

1. **Never expose API keys in client-side code** - Use token-based authentication
2. **Configure CORS properly** - Don't use `CORS_ORIGINS=*` in production
3. **Validate inputs** - The widget sanitizes inputs, but always validate on the backend
4. **Use HTTPS** - Always use HTTPS in production
5. **Rate limiting** - Implement rate limiting on your API server

## Limitations (Phase 1)

The following features are not included in Phase 1 but may be added in future phases:

- Mermaid diagram rendering
- LaTeX/Math formula rendering
- Syntax highlighting for code blocks
- Advanced markdown features (tables, task lists, etc.)
- Multi-instance support
- Analytics/telemetry
- Custom themes beyond color

## Message History Format

The widget stores messages in localStorage with the key `lightrag_chatbot_history`. The format is compatible with the main LightRAG web UI:

```json
[
  {
    "id": "unique-id",
    "role": "user",
    "content": "User message text"
  },
  {
    "id": "unique-id",
    "role": "assistant",
    "content": "Assistant response",
    "references": [
      {
        "reference_id": "ref-1",
        "file_path": "/documents/example.pdf",
        "hyperlink": "/documents/example.pdf#page=1"
      }
    ]
  }
]
```

## Example Use Cases

### Demo on Any Website
1. Open any website
2. Paste the widget script in console
3. Configure with your API URL
4. Show the chatbot in action

### Testing API Endpoints
1. Use the widget to test your LightRAG API
2. Verify streaming responses
3. Test different query modes
4. Check reference links

### Custom Integration
1. Copy the widget code
2. Modify styling or behavior
3. Integrate into your own application
4. Customize for your use case

## Support

For issues or questions:
1. Check the troubleshooting section above
2. Review the LightRAG documentation
3. Check browser console for detailed error messages
4. Verify your LightRAG server configuration

## Version

Current version: **1.0.0** (Phase 1)

Check version: `console.log(window.LightRAGWidget.version)`

