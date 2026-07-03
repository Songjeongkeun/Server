import jwt, { decode } from "jsonwebtoken"
import { config } from "../config.mjs"
import * as authRepository from "../data/auth.mjs"

const AUTH_ERROR = { message: "인증에러" }

export const isAuth = async (req, res, next) => {
    const authHeader = req.get("Authorization")
    console.log(authHeader)

    if(!authHeader || !authHeader.startsWith("Bearer ")){
        console.log("헤더에러")
        return res.status(401).json(AUTH_ERROR)
    }
    // Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpZCI6IjZhNDVmNTU5NTc3OTljNTMyNjgxY2Y0ZSIsImlhdCI6MTc4MzAzODA0MywiZXhwIjoxNzgzMTI0NDQzfQ.TS1qQyDv1OrnkhK9_LEyDOWnKLeECfUiT06fKvY25mo

    const token = authHeader.split(" ")[1]
    jwt.verify(token, config.jwt.secretKey, async (error, decoded) => {
        if(error) {
            console.log("토큰 에러")
            return res.status(401).json(AUTH_ERROR)
        }
        // console.log(decoded)
        const user = await authRepository.findById(decoded.id)
        if(!user){
            console.log("해당 아이디 없음")
            return res.status(401).json(AUTH_ERROR)
        }
        console.log("user.id: ", user.id)
        console.log("user.userid: ", user.userid)
        req.id = user.id
        req.token = token
        next()
    })
}

    