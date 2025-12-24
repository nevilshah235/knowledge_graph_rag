# Testing Guide for LightRAG Console Widget

This guide provides comprehensive testing instructions for the console widget.

## Quick Test

1. **Open any website** (or use `test.html`)
2. **Open browser console** (F12 or Cmd+Option+I)
3. **Copy and paste** the entire `console-widget.js` file
4. **Initialize** the widget:
   ```javascript
   window.LightRAGWidget.init({
     apiUrl: 'http://localhost:9621',
     apiKey: '' // Add if required
   });
   ```
5. **Look for the floating button** in the bottom-right corner
6. **Click it** to open the chat dialog

## Automated Testing

### Run Validation Tests

After pasting `console-widget.js`, also paste `test-validation.js` to run automated tests:

```javascript
// Paste test-validation.js into console
// Or load it via the test.html page
```

The validation script tests:
- ✅ Widget loading and API availability
- ✅ Configuration management
- ✅ UI element creation
- ✅ Dialog open/close functionality
- ✅ Config updates
- ✅ Widget destruction and cleanup

## Manual Testing Checklist

### Basic Functionality

- [ ] **Widget loads**: No console errors after pasting script
- [ ] **Button appears**: Floating button visible in bottom-right corner
- [ ] **Button clickable**: Button responds to clicks
- [ ] **Dialog opens**: Chat dialog appears when button clicked
- [ ] **Dialog closes**: Dialog closes when X button or overlay clicked
- [ ] **Input works**: Can type in the input field
- [ ] **Send button works**: Send button is clickable

### API Integration

- [ ] **API connection**: Widget connects to configured API URL
- [ ] **Authentication**: Works with API key if required
- [ ] **Streaming**: Responses stream in real-time (not all at once)
- [ ] **Error handling**: Shows user-friendly error messages
- [ ] **CORS**: Works across different origins (if CORS configured)

### Message Features

- [ ] **Send message**: Can send a message and receive response
- [ ] **Message display**: User and assistant messages display correctly
- [ ] **Markdown rendering**: 
  - Headers (#, ##, ###) render correctly
  - Bold (**text**) renders correctly
  - Italic (*text*) renders correctly
  - Code blocks (```code```) render correctly
  - Links ([text](url)) render correctly
- [ ] **References**: Source references appear with clickable links
- [ ] **Streaming updates**: Text appears incrementally as it streams

### History & Persistence

- [ ] **History loads**: Previous messages load on initialization
- [ ] **History saves**: Messages persist after page reload
- [ ] **History format**: Compatible with main LightRAG UI format

### UI/UX

- [ ] **Responsive**: Works on mobile devices
- [ ] **Dark mode**: Adapts to system dark mode preference
- [ ] **Animations**: Smooth transitions when opening/closing
- [ ] **Scrolling**: Message area scrolls to bottom automatically
- [ ] **Keyboard shortcuts**: 
  - Enter sends message
  - Shift+Enter creates new line
  - Escape closes dialog (if implemented)

### Error Scenarios

- [ ] **Network error**: Shows helpful message when API unreachable
- [ ] **CORS error**: Shows CORS configuration instructions
- [ ] **Auth error**: Prompts for API key/token if needed
- [ ] **API error**: Displays API error messages in chat
- [ ] **Invalid config**: Warns if API URL not configured

### Browser Compatibility

Test on:
- [ ] **Chrome** (latest)
- [ ] **Firefox** (latest)
- [ ] **Safari** (latest)
- [ ] **Edge** (latest)
- [ ] **Mobile Chrome** (Android)
- [ ] **Mobile Safari** (iOS)

### Edge Cases

- [ ] **Empty messages**: Cannot send empty messages
- [ ] **Long messages**: Handles long messages correctly
- [ ] **Special characters**: Handles special characters in messages
- [ ] **Multiple instances**: Only one widget instance at a time
- [ ] **Destroy and recreate**: Can destroy and reinitialize widget
- [ ] **localStorage disabled**: Gracefully handles disabled localStorage

## Testing with Different Websites

Test the widget on various websites to ensure it works across different contexts:

1. **Simple HTML page**: Basic HTML page
2. **React app**: Test on a React-based website
3. **WordPress site**: Test on a WordPress site
4. **E-commerce site**: Test on an e-commerce platform
5. **News site**: Test on a news website

## Testing API Scenarios

### With Local API

```javascript
window.LightRAGWidget.init({
  apiUrl: 'http://localhost:9621',
  apiKey: '' // If required
});
```

### With Remote API

```javascript
window.LightRAGWidget.init({
  apiUrl: 'https://your-api-domain.com',
  apiKey: 'your-api-key'
});
```

### With Authentication

```javascript
// Using API key
window.LightRAGWidget.init({
  apiUrl: 'http://localhost:9621',
  apiKey: 'your-api-key'
});

// Using Bearer token
window.LightRAGWidget.init({
  apiUrl: 'http://localhost:9621',
  token: 'your-bearer-token'
});
```

## Performance Testing

- [ ] **Load time**: Widget loads quickly (< 1 second)
- [ ] **Memory usage**: No memory leaks after extended use
- [ ] **Streaming performance**: Smooth streaming without lag
- [ ] **DOM updates**: Efficient DOM updates during streaming

## Security Testing

- [ ] **Input sanitization**: XSS attempts are blocked
- [ ] **API key handling**: API keys not exposed in DOM
- [ ] **CORS validation**: Respects CORS policies
- [ ] **localStorage security**: Sensitive data not stored insecurely

## Troubleshooting Test Failures

### Widget doesn't load
- Check browser console for errors
- Verify script was pasted completely
- Check browser compatibility

### Button doesn't appear
- Check if `init()` was called
- Verify no CSS conflicts
- Check z-index issues

### API connection fails
- Verify API server is running
- Check API URL is correct
- Verify CORS is configured
- Check network tab for errors

### Streaming doesn't work
- Check browser supports ReadableStream
- Verify API endpoint returns NDJSON
- Check network tab for streaming response

### Messages don't save
- Check localStorage is enabled
- Verify no quota exceeded errors
- Check browser privacy settings

## Test Results Template

```
Test Date: [Date]
Browser: [Browser and version]
OS: [Operating System]
API URL: [API URL used]

Results:
- Basic Functionality: [Pass/Fail]
- API Integration: [Pass/Fail]
- Message Features: [Pass/Fail]
- History & Persistence: [Pass/Fail]
- UI/UX: [Pass/Fail]
- Error Scenarios: [Pass/Fail]
- Browser Compatibility: [Pass/Fail]

Notes:
[Any issues or observations]
```

## Continuous Testing

For ongoing testing, consider:

1. **Automated browser testing**: Use tools like Selenium or Playwright
2. **Cross-browser testing**: Use services like BrowserStack
3. **Performance monitoring**: Track load times and memory usage
4. **Error tracking**: Monitor console errors in production

## Reporting Issues

When reporting test failures, include:
- Browser and version
- Operating system
- Steps to reproduce
- Console errors (if any)
- Network tab errors (if any)
- Screenshots (if applicable)

