const useridInput = document.getElementById("useridInput")
const passwordInput = document.getElementById("passwordInput")
const loginBtn = document.getElementById("loginBtn")
const goSignupBtn = document.getElementById("goSignupBtn")

loginBtn.addEventListener("click", async () => {
    const userid = useridInput.value.trim()
    const password = passwordInput.value

    if (!userid) {
        alert("아이디를 입력하세요.")
        return
    }
    if (!password) {
        alert("비밀번호를 입력하세요.")
        return
    }

    try {
        const response = await fetch("http://127.0.0.1:8080/auth/login", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                userid,
                password
            })
        })
        const data = await response.json()
        if(response.status === 401){
            alert(data.message)
            return
        }
        localStorage.setItem("token", data.token)
        alert("로그인 성공")
        location.href = "./posts.html"
    } catch (error) {
        console.log("로그인 요청 실패:", error)
    }
})

goSignupBtn.addEventListener("click", () => {
    location.href = "./signup.html"
})