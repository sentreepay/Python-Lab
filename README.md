# Python Lab｜Python 程式設計 AI 學習平台

三欄工作台包含 Monaco 編輯器、10 道入門練習、Docker 隔離執行與自動測試、SQLite 學習紀錄，以及可接 OpenRouter 的五項助教功能。

## 啟動

需要 Python 3.10+ 與已啟動的 Docker（Windows / macOS 可用 Docker Desktop）。

```
python -m pip install -r requirements.txt
docker build -t python-lab-runner .
```

macOS / Linux：

```sh
PYTHON_LAB_IMAGE=python-lab-runner python app.py
```

Windows PowerShell：

```powershell
$env:PYTHON_LAB_IMAGE = "python-lab-runner"
python app.py
```

瀏覽 http://127.0.0.1:3000/ 。平台預設只在本機監聽，提供個人練習與課堂展示。

## 啟用 OpenRouter

啟動前用環境變數 `OPENROUTER_API_KEY` 提供自己的金鑰。金鑰只存在後端。重新啟動後，助教選單會從模型目錄載入至多三個可用的免費文字模型。免費額度或模型可用性可能變動。未設定金鑰時使用有清楚標示的離線規則提示。回覆以完整訊息顯示。

## Demo

1. 選「累加 1 到 n」。將程式改成下方第一段，在最後留一個空行後加上 `print(solve(5))`。
2. 按「執行程式」，讀取 NameError，再按「錯誤診斷」。
3. 將 `number` 改成 `i`，點「執行測試」，應顯示 3 / 3。
4. 重新整理，確認程式碼、完成狀態與助教回覆保留。

```python
def solve(n):
    total = 0
    for i in range(1, n + 1):
        total += number
    return total

print(solve(5))
```

同一瀏覽器的識別碼存在 localStorage，紀錄儲存在 `progress.sqlite3`。換瀏覽器或清除網站資料後會取得新的識別碼。OpenRouter 回覆會傳送該題程式碼與執行資訊，請使用練習範例。

題庫在 `exercises.py`，後端 API 在 `app.py`，隔離執行器在 `runner.py`，介面在 `web/`。Monaco Editor 隨專案附帶，授權見 `web/vs/LICENSE`。
