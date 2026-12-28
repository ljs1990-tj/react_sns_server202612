const express = require('express');
const bcrypt = require("bcrypt");
const router = express.Router();
const jwt = require('jsonwebtoken');
require('dotenv').config();

let connection;
router.setConnection = (conn) => {
    connection = conn;
}

router.post("/join", async (req, res) => {
    const { userId, pwd, userName } = req.body;
    try {
        const hashPwd = await bcrypt.hash(pwd, Number(process.env.HASH_ROUND));
        await connection.execute(
            `INSERT INTO TBL_USER(USERID, PWD, NAME) VALUES(:userId, :hashPwd, :userName)`,
            [userId, hashPwd, userName],
            { autoCommit : true }
        );
       
        res.json({
            message : "가입 ㅊㅋ",
            success : true
        });
    } catch (error) {
        console.error('에러 발생!', error);
        res.status(500).json({
            message : "서버 에러 발생!",
            success : false
        });
    }
});

router.post("/login", async (req, res) => {
    const { userId, pwd } = req.body;
    try {
        let result = await connection.execute(
            `SELECT * FROM TBL_USER WHERE USERID = '${userId}'`);
        const columnNames = result.metaData.map(column => column.name);
        // 쿼리 결과를 JSON 형태로 변환
        const rows = result.rows.map(row => {
        // 각 행의 데이터를 컬럼명에 맞게 매핑하여 JSON 객체로 변환
        const obj = {};
        columnNames.forEach((columnName, index) => {
            obj[columnName] = row[index];
            });
            return obj;
        });    
        let message = "";
        let success = false;    
        if(rows.length > 0){
            let match = await bcrypt.compare(pwd, rows[0].PWD);
            if(match){
                message = "로그인 성공!";
                success = true;
                let user = rows[0];
                const token = jwt.sign({userId : user.USERID, name : user.NAME, status : user.STATUS}, process.env.JWT_KEY, {expiresIn : '1h'});
                return res.json({
                            message,
                            success,
                            token
                        });
            } else {
                message = "비밀번호 확인하셈";
            }
        } else {
            message = "없는 아이디!";
        }

        res.json({
            message,
            success
        });
    } catch (error) {
        console.error('에러 발생!', error);
        res.status(500).json({
            message : "서버 에러 발생!",
            success : false
        });
    }
});

router.get("/:userId", async (req, res) => {
    const { userId } = req.params;
    const query = `
        SELECT 
            U.USERID, NAME, FOLLOWER, FOLLOWING, INTRO, NVL(CNT, 0) AS CNT
        FROM TBL_USER U
        LEFT JOIN (
            SELECT USERID, COUNT(*) AS CNT
            FROM TBL_FEED
            GROUP BY USERID
        ) F ON U.USERID = F.USERID
        WHERE U.USERID = '${userId}'
    `

    try {
        let result = await connection.execute(query);
        const columnNames = result.metaData.map(column => column.name);
        // 쿼리 결과를 JSON 형태로 변환
        const rows = result.rows.map(row => {
        // 각 행의 데이터를 컬럼명에 맞게 매핑하여 JSON 객체로 변환
        const obj = {};
        columnNames.forEach((columnName, index) => {
            obj[columnName] = row[index];
            });
            return obj;
        });  

        res.json({
            info : rows[0],
            success : true
        });
    } catch (error) {
        console.error('에러 발생!', error);
        res.status(500).json({
            message : "서버 에러 발생!",
            success : false
        });
    }
})

module.exports = router;
