import express from "express"
import { isAuth } from "../middleware/auth.mjs"
import * as postController from "../controller/posts.mjs"

const router = express.Router()

// 전체 포스트 가져오기

// 글 번호에 대한 포스트 가져오기

// 포스트 쓰기
// http://127.0.0.1:8080/post
// 포스트 수정하기
router.post("/", isAuth, postController.createPost)
// 포스트 삭제하기

export default router