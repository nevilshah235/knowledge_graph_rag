# Quick Start Guide

Get the LightRAG chatbot widget running in 3 steps!

## Step 1: Copy the Widget Script

Open `console-widget.js` and copy the entire file contents.

## Step 2: Paste into Browser Console

1. Open any website
2. Press `F12` (or `Cmd+Option+I` on Mac) to open developer console
3. Paste the copied script
4. Press `Enter`

You should see: `LightRAG Widget loaded. Call window.LightRAGWidget.init(...) to start.`

## Step 3: Initialize and Use

```javascript
// Initialize with your API URL
window.LightRAGWidget.init({
  apiUrl: 'http://localhost:9621',
  apiKey: '' // Add if your API requires authentication
});

// The floating button should now appear in the bottom-right corner!
// Click it to start chatting.
```

## That's It! 🎉

The widget is now ready to use. Click the floating button to open the chat dialog.

## Need Help?

- **Full Documentation**: See [README.md](README.md)
- **Testing Guide**: See [TESTING.md](TESTING.md)
- **Test Page**: Open [test.html](test.html) in your browser

## Common Issues

**Button doesn't appear?**
- Make sure you called `init()` with a valid `apiUrl`

**CORS errors?**
- Set `CORS_ORIGINS=*` in your `.env` file for development
- Restart your LightRAG server

**API connection fails?**
- Verify your LightRAG server is running
- Check the API URL is correct
- Ensure the server is accessible from your browser

## Example Usage

```javascript
// Basic usage
window.LightRAGWidget.init({
  apiUrl: 'http://localhost:9621'
});

// With API key
window.LightRAGWidget.init({
  apiUrl: 'http://localhost:9621',
  apiKey: 'your-api-key'
});

// Custom configuration
window.LightRAGWidget.init({
  apiUrl: 'http://localhost:9621',
  title: 'My Custom Chatbot',
  primaryColor: '#3b82f6',
  position: 'bottom-left'
});

// Programmatically open chat
window.LightRAGWidget.open();

// Send a message programmatically
window.LightRAGWidget.sendMessage('Hello!');

// Update configuration
window.LightRAGWidget.updateConfig({
  primaryColor: '#ef4444'
});
```

Happy chatting! 💬

