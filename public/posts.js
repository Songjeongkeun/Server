const postList = document.getElementById("postList")
const postText = document.getElementById("postText")
const createPostBtn = document.getElementById("createPostBtn")

async function loadPosts() {
    const token = localStorage.getItem("token")

    if (!token) {
        alert("로그인이 필요합니다.")
        location.href = "./index.html"
        return
    }

    try {
        const response = await fetch("http://127.0.0.1:8080/post", {
            method: "GET",
            headers: {
                "Authorization": `Bearer ${token}`
            }
        })
        const posts = await response.json()

        postList.innerHTML = ""

        posts.forEach((post) => {
            const li = document.createElement("li")
            li.className = "post-item"
            li.innerHTML = `
            <div>
                <p>작성자: ${post.name}</p>
                <p>작성기간: ${new Date(post.createdAt).toLocaleString()}</p>
                <p>내용: ${post.text}</p>
            </div>
        `

            postList.appendChild(li)
        })
    } catch (error) {
        console.log("게시글 목록 불러오기 실패: ", error)
    }
}

async function createPost() {
    const token = localStorage.getItem("token")
    const text = postText.value.trim()

    if (!token) {
        alert("로그인이 필요합니다.")
        location.href = "./index.html"
        rreturn
    }
    if (!text) {
        alert("게시글 내용을 입력하세요.")
        return
    }

    try {
        const response = await fetch("http://127.0.0.1:8080/post", {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "Authorization": `Bearer ${token}`
            },
            body: JSON.stringify({ text })
        })

        const data = await response.json()

        if (!response.ok) {
            alert("게시글 작성에 실패했습니다.")
            return
        }
        alert("게시글이 작성되었습니다.")

        postText.value = ""

        loadPosts()
    } catch (error) {
        console.log("게시글 작성 실패: ", error)
    }
}

createPostBtn.addEventListener("click", createPost)

loadPosts()