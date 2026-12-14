@echo off
chcp 65001 >nul
rem ปิดพอร์ต 7070 ของ AnyDesk ไม่ให้เครื่องในวงแลนต่อตรงเข้ามา (รายการค้างบนเครื่อง Windows ข้อ AnyDesk)
rem AnyDesk ยังใช้ได้ตามปกติ — เชื่อมต่อผ่านเซิร์ฟเวอร์กลางของ AnyDesk แทน
rem กฎ block ของ Windows Firewall ชนะกฎ allow ของ AnyDesk เสมอ
rem ถอยกลับ: netsh advfirewall firewall delete rule name="Block AnyDesk 7070"

net session >nul 2>&1
if errorlevel 1 (
  echo ต้องใช้สิทธิ์ผู้ดูแลเครื่อง - กำลังเปิดหน้าต่างใหม่ กด Yes ที่หน้าต่างที่เด้งขึ้นมา
  powershell -NoProfile -Command "Start-Process -FilePath '%~f0' -Verb RunAs"
  exit /b 0
)

echo.
echo ===== บล็อกขาเข้าพอร์ต 7070 (AnyDesk) =====
netsh advfirewall firewall delete rule name="Block AnyDesk 7070" >nul 2>&1
netsh advfirewall firewall add rule name="Block AnyDesk 7070" dir=in action=block protocol=TCP localport=7070 profile=any
if errorlevel 1 (
  echo ไม่สำเร็จ - ถ่ายรูปหน้าจอนี้ส่งให้ Claude ดู
) else (
  echo เสร็จแล้ว - บอก Claude ให้ตรวจและติ๊กข้อ AnyDesk
)
pause
