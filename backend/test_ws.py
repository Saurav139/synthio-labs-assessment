#!/usr/bin/env python3
"""
Quick WebSocket test to verify voice flow works end-to-end.
Tests: command detection, task cancellation, message ordering.
"""

import asyncio
import json
import websockets

async def test_voice_flow():
    uri = "ws://localhost:8000/ws"

    try:
        async with websockets.connect(uri) as ws:
            print("[✓] Connected to WebSocket")

            # Test 1: Start presentation
            await ws.send(json.dumps({"type": "start_presentation"}))
            print("[→] Sent: start_presentation")

            # Listen for responses
            print("[◄] Listening for slide_change...")
            response = await asyncio.wait_for(ws.recv(), timeout=2.0)
            msg = json.loads(response) if isinstance(response, str) else response
            print(f"[✓] Got slide_change: slide {msg.get('slide_index')}")

            # Wait for TTS to stream (binary chunks)
            for i in range(5):
                try:
                    data = await asyncio.wait_for(ws.recv(), timeout=1.0)
                    if isinstance(data, bytes):
                        print(f"[✓] Received audio chunk {i+1} ({len(data)} bytes)")
                    else:
                        msg = json.loads(data)
                        print(f"[✓] Received: {msg.get('type')}")
                        if msg.get('type') == 'tts_done':
                            break
                except asyncio.TimeoutError:
                    break

            # Test 2: Interrupt and navigate (command detection)
            print("\n[→] Testing command detection...")
            await ws.send(json.dumps({"type": "interrupt"}))
            await ws.send(json.dumps({"type": "simulate_speech", "text": "slide 3"}))
            print("[→] Sent: simulate_speech 'slide 3'")

            # Should get immediate slide_change without AI pipeline
            response = await asyncio.wait_for(ws.recv(), timeout=2.0)
            msg = json.loads(response)
            if msg.get('type') == 'slide_change':
                print(f"[✓] Got slide_change: slide {msg.get('slide_index')} (command detection working)")

            # Test 3: Rapid commands (second command hang test)
            print("\n[→] Testing rapid sequential commands...")
            await ws.send(json.dumps({"type": "simulate_speech", "text": "next"}))
            print("[→] Sent: 'next' command")

            await asyncio.sleep(0.3)

            await ws.send(json.dumps({"type": "simulate_speech", "text": "slide 2"}))
            print("[→] Sent: 'slide 2' command")

            # Both should succeed without hanging
            for i in range(2):
                try:
                    response = await asyncio.wait_for(ws.recv(), timeout=3.0)
                    msg = json.loads(response)
                    print(f"[✓] Got response {i+1}: {msg.get('type')}")
                except asyncio.TimeoutError:
                    print(f"[✗] Timeout waiting for response {i+1} - possible hang")
                    return

            print("\n[✓] All tests passed!")

    except Exception as e:
        print(f"[✗] Error: {e}")

if __name__ == "__main__":
    asyncio.run(test_voice_flow())
