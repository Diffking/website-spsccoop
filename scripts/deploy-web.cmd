@echo off
chcp 65001 >nul
rem Build เว็บใหม่แล้วสตาร์ต web ด้วย image ใหม่
rem ใช้แทน docker compose build ที่ตัน (ดู AGENTS.md หัวข้อรอบการ deploy)
rem build พังตรงไหน = หยุดทันที เว็บจริงยังรันตัวเก่าต่อ ไม่มีใครรู้สึก

cd /d "%~dp0.."

echo.
echo ===== ขั้น 1/3 : build เว็บ (หลายนาที เว็บจริงยังใช้ได้ปกติ) =====
docker build --pull -t webcoopsmile-web .
if errorlevel 1 goto fail

echo.
echo ===== ขั้น 2/3 : build ตัวอัปเดตฐานข้อมูล =====
docker build --target build -t webcoopsmile-migrate .
if errorlevel 1 goto fail

echo.
echo ===== ขั้น 3/3 : สตาร์ตเว็บด้วยตัวใหม่ (เว็บสะดุด 1-2 นาที) =====
docker compose up -d web
if errorlevel 1 goto fail

echo.
echo ===== เสร็จแล้ว =====
echo ไปที่หลังบ้าน - ความปลอดภัย - กด "ตรวจเดี๋ยวนี้"
exit /b 0

:fail
echo.
echo ===== ไม่สำเร็จ - หยุดแล้ว เว็บจริงยังใช้ตัวเก่าอยู่ =====
echo คัดลอกข้อความสีแดงข้างบนส่งให้ Claude ดู
exit /b 1
