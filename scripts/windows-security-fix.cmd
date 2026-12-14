@echo off
chcp 65001 >nul
rem แก้รายการค้างบนเครื่อง Windows (หน้าความปลอดภัยหลังบ้าน) ข้อ PostgreSQL 18 + Git
rem ต้องใช้สิทธิ์ผู้ดูแลเครื่อง — ไม่มีสิทธิ์จะเด้งหน้าต่างขอสิทธิ์ (UAC) ให้กด Yes

net session >nul 2>&1
if errorlevel 1 (
  echo ต้องใช้สิทธิ์ผู้ดูแลเครื่อง - กำลังเปิดหน้าต่างใหม่ กด Yes ที่หน้าต่างที่เด้งขึ้นมา
  powershell -NoProfile -Command "Start-Process -FilePath '%~f0' -Verb RunAs"
  exit /b 0
)

echo.
echo ===== ข้อ 1 : ปิด PostgreSQL 18 (ไม่ใช่ของเว็บ ไม่มีใครเขียนข้อมูลตั้งแต่ 7 ม.ค. 2569) =====
echo ข้อมูลไม่หาย - แค่หยุดและไม่ให้เปิดเองตอนบูต
sc stop postgresql-x64-18
sc config postgresql-x64-18 start= disabled
if errorlevel 1 (echo ข้อ 1 ไม่สำเร็จ) else (echo ข้อ 1 เสร็จ)

echo.
echo ===== ข้อ 2 : อัปเดต Git for Windows =====
echo ถ้าตัวติดตั้งบอกว่ามีโปรแกรมใช้ Git อยู่ ให้ปิด VS Code แล้วรันไฟล์นี้ใหม่
winget upgrade --id Git.Git -e --silent --accept-package-agreements --accept-source-agreements
git --version

echo.
echo ===== เสร็จแล้ว =====
echo ไปที่หลังบ้าน - ความปลอดภัย - ติ๊กข้อ PostgreSQL 18 กับข้อ Git
echo (วันไหนต้องใช้ PostgreSQL 18 อีก: sc config postgresql-x64-18 start= auto แล้ว sc start postgresql-x64-18)
pause
