"""
AttendFlow AI - Floating Desktop Notification Toast
Displays a sleek, modern, top-level floating card on Windows to inform employees
about their attendance status in full alignment with enterprise privacy and UI guidelines.
"""

import sys
import time
import argparse
import subprocess
import os

try:
    import tkinter as tk
    from tkinter import font as tkfont
except ImportError:
    tk = None

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
BACKEND_DIR = os.path.abspath(os.path.join(SCRIPT_DIR, ".."))
WORKSPACE_ROOT = os.path.abspath(os.path.join(BACKEND_DIR, ".."))
LAUNCHER_BAT = os.path.join(SCRIPT_DIR, "run_laptop_attendance.bat")
TEST_BAT = (
    os.path.join(BACKEND_DIR, "test_face_recognition.bat")
    if os.path.exists(os.path.join(BACKEND_DIR, "test_face_recognition.bat"))
    else os.path.join(WORKSPACE_ROOT, "test_face_recognition.bat")
)


def show_desktop_toast(status="success", title="", message="", subtitle="TRIVIK Technologies Attendance Portal", duration_ms=7000):
    if not tk:
        print(f"[{status.upper()}] {title} - {message}")
        return

    root = tk.Tk()
    root.withdraw()

    # Style colors and badges based on status
    if status == "success":
        accent_color = "#10B981"      # Emerald Green
        accent_bg = "#064E3B"         # Dark Emerald
        badge_text = "VERIFIED"
        icon_char = "✓"
        default_title = "Your attendance has been marked successfully!"
    elif status == "already_marked":
        accent_color = "#06B6D4"      # Cyan
        accent_bg = "#164E63"         # Dark Cyan
        badge_text = "ALREADY RECORDED"
        icon_char = "ℹ"
        default_title = "Your attendance has already been recorded today."
    elif status == "face_not_recognized":
        accent_color = "#F59E0B"      # Amber / Warm Gold
        accent_bg = "#78350F"         # Dark Amber
        badge_text = "FACE NOT RECOGNIZED"
        icon_char = "✕"
        default_title = "Face not recognized. Please try again."
    elif status == "camera_error":
        accent_color = "#EF4444"      # Crimson Red
        accent_bg = "#881337"         # Dark Crimson
        badge_text = "CAMERA BLOCKED"
        icon_char = "⚠"
        default_title = "Unable to access the camera. Please check camera permissions."
    else:  # generic error
        accent_color = "#EF4444"      # Crimson Red
        accent_bg = "#881337"         # Dark Crimson
        badge_text = "ACTION REQUIRED"
        icon_char = "✕"
        default_title = "Face not recognized. Please try again."

    final_title = title if title.strip() else default_title

    bg_color = "#0B0F19"              # Dark slate
    card_bg = "#111827"               # Slate 900
    border_color = accent_color
    text_primary = "#F9FAFB"
    text_secondary = "#9CA3AF"

    # Create top-level borderless window
    top = tk.Toplevel(root)
    top.overrideredirect(True)
    top.attributes("-topmost", True)
    try:
        top.attributes("-alpha", 0.97)
    except Exception:
        pass

    # Dimensions & Positioning (Top-Right of screen)
    has_action_btn = status in ["face_not_recognized", "camera_error", "error"]
    window_w = 440
    window_h = 160 if has_action_btn else 130
    screen_w = top.winfo_screenwidth()
    margin_x = 24
    margin_y = 36
    pos_x = screen_w - window_w - margin_x
    pos_y = margin_y
    top.geometry(f"{window_w}x{window_h}+{pos_x}+{pos_y}")

    # Outer border container
    outer_frame = tk.Frame(top, bg=border_color, padx=2, pady=2)
    outer_frame.pack(fill="both", expand=True)

    # Main card container
    card = tk.Frame(outer_frame, bg=bg_color, padx=16, pady=12)
    card.pack(fill="both", expand=True)

    # Top row: Icon + Title + Close Button
    top_row = tk.Frame(card, bg=bg_color)
    top_row.pack(fill="x")

    # Status Badge / Icon Circle
    icon_lbl = tk.Label(
        top_row,
        text=icon_char,
        font=("Segoe UI", 12, "bold"),
        fg=text_primary,
        bg=accent_bg,
        width=3,
        height=1
    )
    icon_lbl.pack(side="left", padx=(0, 10))

    # Title & Badge frame
    title_box = tk.Frame(top_row, bg=bg_color)
    title_box.pack(side="left", fill="x", expand=True)

    title_lbl = tk.Label(
        title_box,
        text=final_title,
        font=("Segoe UI", 10, "bold"),
        fg=text_primary,
        bg=bg_color,
        anchor="w",
        justify="left",
        wraplength=340
    )
    title_lbl.pack(anchor="w")

    subtitle_lbl = tk.Label(
        title_box,
        text=f"{badge_text} • {subtitle}",
        font=("Consolas", 8, "bold"),
        fg=accent_color,
        bg=bg_color,
        anchor="w"
    )
    subtitle_lbl.pack(anchor="w")

    # Close button
    def on_close():
        try:
            top.destroy()
            root.destroy()
        except Exception:
            pass

    close_btn = tk.Label(
        top_row,
        text="✕",
        font=("Segoe UI", 10),
        fg=text_secondary,
        bg=bg_color,
        cursor="hand2"
    )
    close_btn.pack(side="right", padx=(4, 0))
    close_btn.bind("<Button-1>", lambda e: on_close())

    # Message text
    msg_lbl = tk.Label(
        card,
        text=message,
        font=("Segoe UI", 9),
        fg=text_secondary,
        bg=bg_color,
        anchor="w",
        justify="left",
        wraplength=400
    )
    msg_lbl.pack(fill="x", pady=(6, 4))

    # Action buttons for error status
    if has_action_btn:
        btn_frame = tk.Frame(card, bg=bg_color)
        btn_frame.pack(fill="x", pady=(4, 0))

        def retry_scan():
            on_close()
            try:
                target_bat = TEST_BAT if os.path.exists(TEST_BAT) else LAUNCHER_BAT
                subprocess.Popen(["cmd.exe", "/c", target_bat], cwd=PROJECT_ROOT)
            except Exception as e:
                print(f"[RETRY ERROR] {e}")

        retry_btn = tk.Button(
            btn_frame,
            text="🔄 Retry Face Recognition Now",
            font=("Segoe UI", 9, "bold"),
            bg=accent_bg,
            fg=text_primary,
            activebackground=accent_color,
            activeforeground="#FFFFFF",
            relief="flat",
            padx=10,
            pady=3,
            cursor="hand2",
            command=retry_scan
        )
        retry_btn.pack(side="left")

        if status == "camera_error":
            def open_camera_settings():
                try:
                    os.system("start ms-settings:privacy-webcam")
                except Exception:
                    pass

            perm_btn = tk.Button(
                btn_frame,
                text="⚙ Camera Permissions",
                font=("Segoe UI", 8),
                bg="#1F2937",
                fg="#D1D5DB",
                activebackground="#374151",
                activeforeground="#FFFFFF",
                relief="flat",
                padx=8,
                pady=3,
                cursor="hand2",
                command=open_camera_settings
            )
            perm_btn.pack(side="left", padx=(8, 0))

    # Click anywhere on card to dismiss (unless button)
    card.bind("<Button-1>", lambda e: on_close())

    # Auto-dismiss timer
    top.after(duration_ms, on_close)

    root.update()
    root.mainloop()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="AttendFlow AI Desktop Toast Notification")
    parser.add_argument(
        "--status",
        type=str,
        default="success",
        choices=["success", "already_marked", "face_not_recognized", "camera_error", "error"]
    )
    parser.add_argument("--title", type=str, default="")
    parser.add_argument("--message", type=str, default="")
    parser.add_argument("--subtitle", type=str, default="TRIVIK Technologies Attendance Portal")
    parser.add_argument("--duration", type=int, default=7000)
    args = parser.parse_args()

    show_desktop_toast(
        status=args.status,
        title=args.title,
        message=args.message,
        subtitle=args.subtitle,
        duration_ms=args.duration
    )
