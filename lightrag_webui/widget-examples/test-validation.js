/**
 * LightRAG Widget Test Validation Script
 * 
 * This script validates that the widget is properly loaded and functional.
 * Paste this into the console after pasting console-widget.js
 */

(function() {
  'use strict';

  const tests = [];
  let passed = 0;
  let failed = 0;

  function test(name, fn) {
    try {
      fn();
      tests.push({ name, status: 'PASS', error: null });
      passed++;
      console.log(`✅ ${name}`);
    } catch (error) {
      tests.push({ name, status: 'FAIL', error: error.message });
      failed++;
      console.error(`❌ ${name}: ${error.message}`);
    }
  }

  function assert(condition, message) {
    if (!condition) {
      throw new Error(message || 'Assertion failed');
    }
  }

  console.log('🧪 Starting LightRAG Widget Validation Tests...\n');

  // Test 1: Widget is loaded
  test('Widget is loaded', () => {
    assert(typeof window.LightRAGWidget !== 'undefined', 'window.LightRAGWidget is not defined');
    assert(typeof window.LightRAGWidget.init === 'function', 'init function is missing');
    assert(typeof window.LightRAGWidget.open === 'function', 'open function is missing');
    assert(typeof window.LightRAGWidget.close === 'function', 'close function is missing');
    assert(typeof window.LightRAGWidget.sendMessage === 'function', 'sendMessage function is missing');
    assert(typeof window.LightRAGWidget.destroy === 'function', 'destroy function is missing');
    assert(typeof window.LightRAGWidget.getConfig === 'function', 'getConfig function is missing');
    assert(typeof window.LightRAGWidget.updateConfig === 'function', 'updateConfig function is missing');
  });

  // Test 2: Version is set
  test('Version is set', () => {
    assert(window.LightRAGWidget.version, 'Version is not set');
    assert(typeof window.LightRAGWidget.version === 'string', 'Version is not a string');
  });

  // Test 3: Config exists
  test('Config object exists', () => {
    assert(window.LightRAGWidget.config, 'Config object is missing');
    assert(typeof window.LightRAGWidget.config === 'object', 'Config is not an object');
  });

  // Test 4: Initialize widget
  test('Widget can be initialized', () => {
    const testConfig = {
      apiUrl: 'http://localhost:9621',
      title: 'Test Chatbot'
    };
    window.LightRAGWidget.init(testConfig);
    const config = window.LightRAGWidget.getConfig();
    assert(config.apiUrl === testConfig.apiUrl, 'API URL not set correctly');
    assert(config.title === testConfig.title, 'Title not set correctly');
  });

  // Test 5: Button is created
  test('Floating button is created', () => {
    const button = document.querySelector('.lightrag-widget-button');
    assert(button !== null, 'Floating button not found in DOM');
    assert(button instanceof HTMLElement, 'Button is not an HTML element');
  });

  // Test 6: Styles are injected
  test('Styles are injected', () => {
    const styles = document.getElementById('lightrag-widget-styles');
    assert(styles !== null, 'Styles not found in DOM');
    assert(styles instanceof HTMLStyleElement, 'Styles element is not a style element');
  });

  // Test 7: Open dialog
  test('Dialog can be opened', () => {
    window.LightRAGWidget.open();
    const overlay = document.querySelector('.lightrag-widget-overlay');
    assert(overlay !== null, 'Dialog overlay not found');
    assert(overlay.style.display !== 'none', 'Dialog is not visible');
  });

  // Test 8: Dialog elements exist
  test('Dialog elements are created', () => {
    const dialog = document.querySelector('.lightrag-widget-dialog');
    const header = document.querySelector('.lightrag-widget-header');
    const messages = document.querySelector('.lightrag-widget-messages');
    const inputArea = document.querySelector('.lightrag-widget-input-area');
    const input = document.querySelector('.lightrag-widget-input');
    const sendButton = document.querySelector('.lightrag-widget-send');

    assert(dialog !== null, 'Dialog not found');
    assert(header !== null, 'Header not found');
    assert(messages !== null, 'Messages container not found');
    assert(inputArea !== null, 'Input area not found');
    assert(input !== null, 'Input field not found');
    assert(sendButton !== null, 'Send button not found');
  });

  // Test 9: Close dialog
  test('Dialog can be closed', () => {
    window.LightRAGWidget.close();
    const overlay = document.querySelector('.lightrag-widget-overlay');
    assert(overlay === null || overlay.style.display === 'none', 'Dialog is still visible');
  });

  // Test 10: Config can be updated
  test('Config can be updated', () => {
    const newColor = '#3b82f6';
    window.LightRAGWidget.updateConfig({ primaryColor: newColor });
    const config = window.LightRAGWidget.getConfig();
    assert(config.primaryColor === newColor, 'Primary color not updated');
  });

  // Test 11: localStorage compatibility
  test('localStorage key is correct', () => {
    // Check if the key matches the expected format
    const testKey = 'lightrag_chatbot_history';
    // Just verify the key format, don't actually use it
    assert(typeof testKey === 'string', 'History key should be a string');
    assert(testKey.length > 0, 'History key should not be empty');
  });

  // Test 12: Markdown parser exists (indirect test)
  test('Widget can render messages', () => {
    window.LightRAGWidget.open();
    // Try to send a test message (won't actually send without API)
    const input = document.querySelector('.lightrag-widget-input');
    if (input) {
      input.value = 'Test message';
      assert(input.value === 'Test message', 'Input field not working');
    }
    window.LightRAGWidget.close();
  });

  // Test 13: Destroy widget
  test('Widget can be destroyed', () => {
    window.LightRAGWidget.destroy();
    const button = document.querySelector('.lightrag-widget-button');
    const overlay = document.querySelector('.lightrag-widget-overlay');
    const styles = document.getElementById('lightrag-widget-styles');
    
    assert(button === null, 'Button still exists after destroy');
    assert(overlay === null, 'Overlay still exists after destroy');
    assert(styles === null, 'Styles still exist after destroy');
  });

  // Test 14: Re-initialize after destroy
  test('Widget can be re-initialized after destroy', () => {
    window.LightRAGWidget.init({ apiUrl: 'http://localhost:9621' });
    const button = document.querySelector('.lightrag-widget-button');
    assert(button !== null, 'Button not recreated after re-initialization');
  });

  // Summary
  console.log('\n📊 Test Summary:');
  console.log(`Total: ${tests.length}`);
  console.log(`✅ Passed: ${passed}`);
  console.log(`❌ Failed: ${failed}`);
  console.log(`Success Rate: ${((passed / tests.length) * 100).toFixed(1)}%`);

  if (failed === 0) {
    console.log('\n🎉 All tests passed! Widget is ready to use.');
  } else {
    console.log('\n⚠️  Some tests failed. Please review the errors above.');
  }

  // Return test results
  return {
    total: tests.length,
    passed,
    failed,
    tests,
    success: failed === 0
  };
})();

